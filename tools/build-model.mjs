import { createRequire } from 'node:module';
import { readFile, writeFile, readdir, mkdir, rm, copyFile, stat } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const require = createRequire(import.meta.url);
const obj2gltf = require('obj2gltf');

const root = path.resolve(import.meta.dirname, '..');
const modelId = process.argv[2] || '1';
const sourceDir = path.join(root, 'model', modelId);
const outputDir = path.join(root, 'models', modelId);
const tempRoot = path.join(root, '.build-tmp');

let sourceObjFile = null;

const SMALL_SIZE = 1024;
const LARGE_SIZE = 2048;
const JPEG_QUALITY = 90;

function MakeMaterialName (file) {
  const match = file.match(/^Material_(\d+)_diffuseColor\.png$/);
  return match ? `Material_${match[1]}` : null;
}

function MakeTextureName (materialName, size) {
  return `tex_${materialName.replace('Material_', '')}_${size}.jpg`;
}

function BuildMtl (materials, textureNames) {
  let lines = [];
  for (const materialName of materials) {
    lines.push(`newmtl ${materialName}`);
    lines.push(`map_Kd ${textureNames.get(materialName)}`);
    lines.push('Kd 1.000000 1.000000 1.000000');
    lines.push('Ka 0.000000 0.000000 0.000000');
    lines.push('Ks 0.000000 0.000000 0.000000');
    lines.push('d 1.000000');
    lines.push('illum 2');
    lines.push('');
  }
  return lines.join('\n');
}

async function PrepareTextures (sourceDir, targetDir) {
  const entries = await readdir(sourceDir);
  const pngFiles = entries.filter((name) => MakeMaterialName(name) !== null);
  pngFiles.sort((a, b) => {
    return parseInt(MakeMaterialName(a).replace('Material_', ''), 10) -
      parseInt(MakeMaterialName(b).replace('Material_', ''), 10);
  });

  const materials = [];
  const smallNames = new Map();
  const largeNames = new Map();
  let sourceBytes = 0;
  let smallBytes = 0;
  let largeBytes = 0;

  for (const pngFile of pngFiles) {
    const materialName = MakeMaterialName(pngFile);
    const sourcePath = path.join(sourceDir, pngFile);
    const metadata = await sharp(sourcePath).metadata();
    const originalSize = Math.max(metadata.width || 0, metadata.height || 0);
    const largeSize = Math.min(LARGE_SIZE, originalSize);
    const smallName = MakeTextureName(materialName, SMALL_SIZE);
    const largeName = MakeTextureName(materialName, LARGE_SIZE);

    await sharp(sourcePath)
      .resize(SMALL_SIZE, SMALL_SIZE, { fit: 'fill' })
      .flatten({ background: '#000000' })
      .jpeg({ quality: JPEG_QUALITY, mozjpeg: true })
      .toFile(path.join(targetDir, smallName));

    await sharp(sourcePath)
      .resize(largeSize, largeSize, { fit: 'fill' })
      .flatten({ background: '#000000' })
      .jpeg({ quality: JPEG_QUALITY, mozjpeg: true })
      .toFile(path.join(targetDir, largeName));

    materials.push(materialName);
    smallNames.set(materialName, smallName);
    largeNames.set(materialName, largeName);
    sourceBytes += (await stat(sourcePath)).size;
    smallBytes += (await stat(path.join(targetDir, smallName))).size;
    largeBytes += (await stat(path.join(targetDir, largeName))).size;
    console.log(`texture ${materialName}: ${originalSize} -> ${SMALL_SIZE}/${largeSize}`);
  }

  return {
    materials,
    smallNames,
    largeNames,
    sourceBytes,
    smallBytes,
    largeBytes
  };
}

async function ConvertModel (name, mtlName, textureNames) {
  const tempDir = path.join(tempRoot, name);
  await mkdir(tempDir, { recursive: true });

  const objSource = await readFile(path.join(sourceDir, sourceObjFile), 'utf8');
  const objContent = objSource.replace(/^mtllib .*$/m, `mtllib ${mtlName}`);
  const objPath = path.join(tempDir, 'model.obj');
  await writeFile(objPath, objContent, 'utf8');
  await writeFile(path.join(tempDir, mtlName), BuildMtl([...textureNames.keys()], textureNames), 'utf8');

  for (const textureName of textureNames.values()) {
    await copyFile(path.join(tempRoot, textureName), path.join(tempDir, textureName));
  }

  const glb = await obj2gltf(objPath, {
    binary: true
  });
  const outputPath = path.join(outputDir, `${name}.glb`);
  await writeFile(outputPath, glb);
  console.log(`${name}.glb: ${(glb.length / (1024 * 1024)).toFixed(2)} MB`);
}

async function ConvertModelWithoutTextures (name, sourceEntries) {
  const tempDir = path.join(tempRoot, name);
  await mkdir(tempDir, { recursive: true });

  const objSource = await readFile(path.join(sourceDir, sourceObjFile), 'utf8');
  const objContent = objSource.replace(/^mtllib .*$/m, 'mtllib model.mtl');
  await writeFile(path.join(tempDir, 'model.obj'), objContent, 'utf8');

  const mtlFile = sourceEntries.find((entry) => entry.toLowerCase().endsWith('.mtl'));
  if (!mtlFile) {
    throw new Error(`No .mtl file found in ${sourceDir}`);
  }
  await copyFile(path.join(sourceDir, mtlFile), path.join(tempDir, 'model.mtl'));

  for (const entry of sourceEntries) {
    if (/\.(png|jpe?g|webp|tga)$/i.test(entry)) {
      await copyFile(path.join(sourceDir, entry), path.join(tempDir, entry));
    }
  }

  const glb = await obj2gltf(path.join(tempDir, 'model.obj'), {
    binary: true
  });
  const outputPath = path.join(outputDir, `${name}.glb`);
  await writeFile(outputPath, glb);
  console.log(`${name}.glb: ${(glb.length / (1024 * 1024)).toFixed(2)} MB`);
}

try {
  await rm(tempRoot, { recursive: true, force: true });
  await mkdir(tempRoot, { recursive: true });
  await mkdir(outputDir, { recursive: true });

  const sourceEntries = await readdir(sourceDir);
  sourceObjFile = sourceEntries.find((name) => name.toLowerCase().endsWith('.obj')) || null;
  if (sourceObjFile === null) {
    throw new Error(`No .obj file found in ${sourceDir}`);
  }

  const pngFiles = sourceEntries.filter((name) => MakeMaterialName(name) !== null);
  if (pngFiles.length === 0) {
    console.log('no material textures found, converting with material colors only');
    await ConvertModelWithoutTextures('model', sourceEntries);
  } else {
    const prepared = await PrepareTextures(sourceDir, tempRoot);
    console.log(`textures: source ${(prepared.sourceBytes / 1024 / 1024).toFixed(1)} MB, ` +
      `1024 ${(prepared.smallBytes / 1024 / 1024).toFixed(1)} MB, ` +
      `2048 ${(prepared.largeBytes / 1024 / 1024).toFixed(1)} MB`);

    await ConvertModel('model-1024', 'model-1024.mtl', prepared.smallNames);
    await ConvertModel('model-2048', 'model-2048.mtl', prepared.largeNames);
  }
} finally {
  await rm(tempRoot, { recursive: true, force: true });
}

console.log('Model build finished.');

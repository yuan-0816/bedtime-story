import { build } from 'esbuild';
import { mkdir, rm } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const vendor = path.join(root, 'vendor', 'o3dv');
const outDir = path.join(root, 'o3dv');

await rm(outDir, { recursive: true, force: true });
await mkdir(outDir, { recursive: true });

await build({
  entryPoints: [path.join(vendor, 'source', 'website', 'index.js')],
  bundle: true,
  minify: true,
  sourcemap: false,
  globalName: 'OV',
  target: ['es2020'],
  legalComments: 'none',
  loader: {
    '.ttf': 'file',
    '.woff': 'file',
    '.woff2': 'file',
    '.svg': 'file'
  },
  outfile: path.join(outDir, 'o3dv.website.min.js'),
  logLevel: 'info'
});

console.log('Viewer build finished.');

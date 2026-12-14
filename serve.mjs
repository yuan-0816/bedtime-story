import http from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const root = import.meta.dirname;
const port = Number(process.env.PORT || 8080);
const host = '0.0.0.0';

const mimeTypes = new Map([
  ['.html', 'text/html; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'],
  ['.mjs', 'text/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'],
  ['.json', 'application/json; charset=utf-8'],
  ['.svg', 'image/svg+xml'],
  ['.png', 'image/png'],
  ['.jpg', 'image/jpeg'],
  ['.jpeg', 'image/jpeg'],
  ['.webp', 'image/webp'],
  ['.ico', 'image/x-icon'],
  ['.woff', 'font/woff'],
  ['.woff2', 'font/woff2'],
  ['.ttf', 'font/ttf'],
  ['.glb', 'model/gltf-binary'],
  ['.gltf', 'model/gltf+json'],
  ['.bin', 'application/octet-stream'],
  ['.obj', 'text/plain; charset=utf-8'],
  ['.mtl', 'text/plain; charset=utf-8'],
  ['.txt', 'text/plain; charset=utf-8'],
  ['.md', 'text/plain; charset=utf-8']
]);

function SendText (response, statusCode, text) {
  response.writeHead(statusCode, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  response.end(text);
}

const server = http.createServer(async (request, response) => {
  try {
    const requestUrl = new URL(request.url, `http://${request.headers.host || 'localhost'}`);
    let pathname = decodeURIComponent(requestUrl.pathname);
    if (pathname.endsWith('/')) {
      pathname += 'index.html';
    }

    const filePath = path.resolve(root, '.' + pathname);
    if (filePath !== root && !filePath.startsWith(root + path.sep)) {
      SendText(response, 403, 'Forbidden');
      return;
    }

    const fileStat = await stat(filePath);
    if (fileStat.isDirectory()) {
      response.writeHead(302, { Location: pathname + '/' });
      response.end();
      return;
    }

    const extension = path.extname(filePath).toLowerCase();
    const etag = `W/"${fileStat.mtimeMs.toString(16)}-${fileStat.size.toString(16)}"`;
    const lastModified = fileStat.mtime.toUTCString();
    const ifNoneMatch = request.headers['if-none-match'];
    const ifModifiedSince = request.headers['if-modified-since'];
    let notModified = false;
    if (ifNoneMatch) {
      notModified = ifNoneMatch.split(',').map((value) => value.trim()).indexOf(etag) !== -1;
    } else if (ifModifiedSince) {
      const modifiedSince = Date.parse(ifModifiedSince);
      notModified = !isNaN(modifiedSince) && fileStat.mtimeMs <= modifiedSince + 999;
    }
    if (notModified) {
      response.writeHead(304, {
        'ETag': etag,
        'Last-Modified': lastModified,
        'Cache-Control': 'no-cache'
      });
      response.end();
      return;
    }

    response.writeHead(200, {
      'Content-Type': mimeTypes.get(extension) || 'application/octet-stream',
      'Content-Length': fileStat.size,
      'Cache-Control': 'no-cache',
      'ETag': etag,
      'Last-Modified': lastModified
    });
    if (request.method === 'HEAD') {
      response.end();
      return;
    }
    createReadStream(filePath).pipe(response);
  } catch (error) {
    if (error && error.code === 'ENOENT') {
      SendText(response, 404, 'Not found');
    } else {
      SendText(response, 500, 'Server error');
    }
  }
});

function GetLanAddresses () {
  const preferred = [];
  const fallback = [];
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    const isVirtual = /vEthernet|VMware|VirtualBox|Tailscale|WSL|Loopback|Hyper-V/i.test(name);
    for (const entry of interfaces[name] || []) {
      if (entry.family !== 'IPv4' || entry.internal) {
        continue;
      }
      const item = { address : entry.address, name : name };
      if (isVirtual) {
        fallback.push(item);
      } else {
        preferred.push(item);
      }
    }
  }
  const sortByLan = (a, b) => {
    const aLan = a.address.startsWith('192.168.') ? 0 : 1;
    const bLan = b.address.startsWith('192.168.') ? 0 : 1;
    return aLan - bLan;
  };
  preferred.sort(sortByLan);
  fallback.sort(sortByLan);
  return preferred.length > 0 ? preferred : fallback;
}

function GetTailscaleAddresses () {
  const addresses = [];
  const interfaces = os.networkInterfaces();
  for (const name of Object.keys(interfaces)) {
    if (!/tailscale/i.test(name)) {
      continue;
    }
    for (const entry of interfaces[name] || []) {
      if (entry.family === 'IPv4' && !entry.internal) {
        addresses.push(entry.address);
      }
    }
  }
  return addresses;
}

server.listen(port, host, () => {
  console.log('');
  console.log('3D viewer is running.');
  console.log(`  Computer: http://localhost:${port}/`);
  for (const item of GetLanAddresses ()) {
    console.log (`  Phone / tablet: http://${item.address}:${port}/  (${item.name})`);
  }
  for (const address of GetTailscaleAddresses ()) {
    console.log (`  Tailscale: http://${address}:${port}/`);
  }
  console.log('');
  console.log('Keep this window open. Press Ctrl+C to stop.');
  console.log('');
});

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE') {
    console.error(`Port ${port} is already in use. Try: $env:PORT=8090; npm run serve`);
  } else {
    console.error(error);
  }
  process.exitCode = 1;
});

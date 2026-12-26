// Untuk cuba di PC sahaja. GitHub Pages tak perlu fail ni.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { exec } from 'node:child_process';
import { dirname, extname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const port = Number(process.env.PORT) || 8000;
const url = `http://localhost:${port}`;
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2' };

createServer(async (req, res) => {
  try {
    const path = decodeURIComponent(new URL(req.url, url).pathname);
    const file = join(root, path.endsWith('/') ? `${path}index.html` : path);
    const type = types[extname(file)];
    if (!type || !file.startsWith(root + sep)) throw new Error('tidak dibenarkan');
    const data = await readFile(file);
    res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' });
    res.end(data);
  } catch {
    res.writeHead(404).end('Tidak dijumpai');
  }
}).listen(port, '127.0.0.1', () => {
  console.log(`BQ Tool: ${url}\nTutup tetingkap ini untuk berhenti.`);
  if (process.argv.includes('--open') && process.platform === 'win32') exec(`start "" ${url}`);
});

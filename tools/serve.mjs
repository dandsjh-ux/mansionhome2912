// Dev server: static files, plus PUT /assets/* for the light baker (localhost only).
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), port = +process.argv[2] || 8830;
const T = { '.html':'text/html', '.js':'text/javascript', '.mjs':'text/javascript', '.css':'text/css', '.svg':'image/svg+xml', '.json':'application/json', '.png':'image/png', '.jpg':'image/jpeg' };
http.createServer((q, s) => { const u = decodeURIComponent(new URL(q.url, 'http://x').pathname), f = path.join(root, u === '/' ? 'index.html' : u);
  if (!f.startsWith(root)) { s.writeHead(403); return s.end(); }
  if (q.method === 'PUT' && /^\/assets\/[\w.-]+$/.test(u)) { q.pipe(fs.createWriteStream(f)).on('finish', () => s.end('ok')); return; }
  fs.readFile(f, (e, d) => { if (e) { s.writeHead(404); return s.end('404'); } s.writeHead(200, { 'content-type': T[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); s.end(d); });
}).listen(port, '127.0.0.1', () => console.log('http://localhost:' + port));

import { readFileSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import { gzipSync } from 'node:zlib';

const output = resolve(process.argv[2] ?? 'dist');
const routes = ['index.html', 'welcome.html', 'login.html', 'main/home.html', 'main/newPost.html', 'main/storyViewer.html'];
const maxGzip = Number(process.env.WEB_BUNDLE_MAX_GZIP_BYTES ?? 950000);
if (!Number.isSafeInteger(maxGzip) || maxGzip <= 0) throw new Error('WEB_BUNDLE_MAX_GZIP_BYTES must be a positive integer');

let exceeded = false;
for (const route of routes) {
  const html = readFileSync(resolve(output, route), 'utf8');
  const tags = html.match(/<(?:script|link)\b[^>]*>/gi) ?? [];
  const files = new Set();
  for (const tag of tags) {
    const match = tag.match(/\b(?:src|href)=["']([^"']+\.js(?:\?[^"']*)?)["']/i);
    if (!match || !match[1].startsWith('/_expo/static/js/')) continue;
    const file = resolve(output, decodeURIComponent(match[1].split('?')[0]).replace(/^\/+/, ''));
    if (!file.startsWith(output + sep)) throw new Error(`Invalid bundle path in ${route}`);
    files.add(file);
  }
  if (!files.size) throw new Error(`No local JavaScript bundles found in ${route}`);
  let bytes = 0;
  let gzipBytes = 0;
  for (const file of files) {
    const content = readFileSync(file);
    bytes += content.length;
    gzipBytes += gzipSync(content).length;
  }
  process.stdout.write(`${route}: ${files.size} files, ${bytes} bytes, ${gzipBytes} gzip bytes\n`);
  if (gzipBytes > maxGzip) exceeded = true;
}
if (exceeded) {
  process.stderr.write(`Web route bundle exceeds ${maxGzip} gzip bytes\n`);
  process.exitCode = 1;
}

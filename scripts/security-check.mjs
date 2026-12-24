import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();

console.log('[security-check] Building frontend...');
execSync('npm --workspace=web run build', { stdio: 'inherit', cwd: root });

const distDir = path.join(root, 'web', 'dist');
if (!fs.existsSync(distDir)) {
  console.error('[security-check] FAIL: web/dist not found');
  process.exit(1);
}

const contentFiles = [
  path.join(root, 'content', 'content.example.json'),
  path.join(root, 'content', 'content.json'),
  path.join(root, 'data', 'content.json'),
].filter((f) => fs.existsSync(f));

const forbidden = new Set();
for (const file of contentFiles) {
  const json = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const day of json.days || []) {
    for (const field of ['title', 'description', 'body', 'badge']) {
      const val = day[field];
      if (typeof val === 'string' && val.trim().length >= 3) {
        forbidden.add(val.trim());
        // Also check significant substrings (first 24 chars) to catch partial splits
        if (val.trim().length > 24) {
          forbidden.add(val.trim().slice(0, 24));
        }
      }
    }
  }
}

function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

const files = walk(distDir);
const leaks = [];

for (const file of files) {
  if (file.endsWith('.map')) {
    leaks.push(`Sourcemap found in production dist: ${path.relative(root, file)}`);
    continue;
  }
  const ext = path.extname(file).toLowerCase();
  if (['.woff', '.woff2', '.png', '.jpg', '.ico'].includes(ext)) continue;

  const text = fs.readFileSync(file, 'utf8');
  const lower = text.toLowerCase();
  for (const needle of forbidden) {
    if (lower.includes(needle.toLowerCase())) {
      leaks.push(`Leaked string "${needle}" in ${path.relative(root, file)}`);
    }
  }
}

if (leaks.length > 0) {
  console.error('[security-check] FAILED! Leaks detected:');
  for (const l of leaks) console.error('  -', l);
  process.exit(1);
}

console.log(
  `[security-check] PASS: checked ${files.length} dist files against ${forbidden.size} forbidden strings from ${contentFiles.length} content file(s). Zero leaks, zero sourcemaps.`,
);

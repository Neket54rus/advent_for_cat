import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const envFile = path.join(root, '.env');
const env = { ...process.env };

if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (!(key in env)) env[key] = val;
  }
}

// Ensure dev data directory has content.json copied from example if missing
const dataDir = path.resolve(root, env.DATA_DIR || './data');
fs.mkdirSync(dataDir, { recursive: true });
const targetContent = path.join(dataDir, 'content.json');
if (!fs.existsSync(targetContent) && !env.CONTENT_JSON_B64) {
  fs.copyFileSync(path.join(root, 'content', 'content.example.json'), targetContent);
  console.log('[dev] Скопирован content.example.json ->', targetContent);
}

env.NODE_ENV = env.NODE_ENV || 'development';
env.DATA_DIR = dataDir;

const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const server = spawn(npmCmd, ['--workspace=server', 'run', 'dev'], { stdio: 'inherit', env, shell: process.platform === 'win32' });
const web = spawn(npmCmd, ['--workspace=web', 'run', 'dev'], { stdio: 'inherit', env, shell: process.platform === 'win32' });

const shutdown = () => {
  server.kill();
  web.kill();
  process.exit(0);
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

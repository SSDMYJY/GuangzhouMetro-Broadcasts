import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const spawnProcess = (label, command, args) => {
  const child = spawn(command, args, {
    cwd: rootDir,
    stdio: 'inherit',
  });
  child.on('exit', (code) => {
    if (!shuttingDown) {
      console.log(`[dev-hmr] ${label} 退出（code=${code}）`);
      shutdown(code || 0);
    }
  });
  return child;
};

let shuttingDown = false;
let children = [];

function shutdown(code = 0) {
  if (shuttingDown) return;
  shuttingDown = true;
  for (const child of children) {
    if (!child.killed) {
      child.kill('SIGTERM');
    }
  }
  setTimeout(() => process.exit(code), 300).unref();
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));

const wranglerBin = path.join(rootDir, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
const vitePlusBin = path.join(rootDir, 'node_modules', 'vite-plus', 'bin', 'vp');
children = [
  spawnProcess('Worker API', process.execPath, [wranglerBin, 'dev', '--local', '--port', '8787']),
  spawnProcess('Vite HMR', process.execPath, [vitePlusBin, 'dev', '--port', '5173']),
];

console.log('[dev-hmr] Worker API: http://localhost:8787（/api 会被代理到这里）');
console.log('[dev-hmr] Vite 前端开发地址：http://localhost:5173');

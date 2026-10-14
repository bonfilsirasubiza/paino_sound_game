// CLI wrapper: runs the browser-side chart validator over every demo song/difficulty.
// Usage:  node tools/validate_charts.mjs [baseUrl]
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const base = process.argv[2] || 'http://127.0.0.1:8000/index.html';
const harness = path.join(__dirname, 'headless_test.mjs');

const child = spawn(process.execPath, [
  harness, base, '--wait', '5000',
  '--eval', "import('/tools/validate_all.js').then(m=>m.run())"
], { stdio: 'inherit' });

child.on('exit', (code) => process.exit(code));

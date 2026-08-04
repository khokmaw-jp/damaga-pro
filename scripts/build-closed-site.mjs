import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const outputDir = path.join(root, 'public');

fs.rmSync(outputDir, { recursive: true, force: true });
fs.mkdirSync(outputDir, { recursive: true });
fs.copyFileSync(path.join(root, '_worker.js'), path.join(outputDir, '_worker.js'));

const outputEntries = fs.readdirSync(outputDir);
if (outputEntries.length !== 1 || outputEntries[0] !== '_worker.js') {
  throw new Error(`Unexpected files in closed-site output: ${outputEntries.join(', ')}`);
}

console.log('Built the closed site: only the HTTP 410 Worker will be deployed.');

import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const outputDir = path.join(root, 'public');
const assetDir = path.join(root, 'assets', 'closed-game');

const assetDataUri = (name) => {
  const content = fs.readFileSync(path.join(assetDir, name)).toString('base64');
  return `data:image/webp;base64,${content}`;
};

fs.rmSync(outputDir, { recursive: true, force: true });
fs.mkdirSync(outputDir, { recursive: true });

const replacements = {
  '__BACKGROUND_DATA_URI__': assetDataUri('twilight-background.webp'),
  '__SPRITES_DATA_URI__': assetDataUri('mojira-sprites.webp'),
  '__OBSTACLES_DATA_URI__': assetDataUri('obstacles.webp'),
  '__TERRAIN_DATA_URI__': assetDataUri('terrain.webp'),
};

let worker = fs.readFileSync(path.join(root, '_worker.js'), 'utf8');
for (const [placeholder, value] of Object.entries(replacements)) {
  worker = worker.replace(placeholder, value);
}
if (worker.includes('_DATA_URI__')) {
  throw new Error('A game asset placeholder was not replaced.');
}
fs.writeFileSync(path.join(outputDir, '_worker.js'), worker);

const outputEntries = fs.readdirSync(outputDir);
if (outputEntries.length !== 1 || outputEntries[0] !== '_worker.js') {
  throw new Error(`Unexpected files in closed-site output: ${outputEntries.join(', ')}`);
}

console.log('Built the closed site: only the HTTP 410 Worker will be deployed.');

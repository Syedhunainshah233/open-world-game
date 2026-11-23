import { build } from 'esbuild';
import { copyFileSync, mkdirSync } from 'fs';

const out = '../app/src/main/assets/game';
mkdirSync(out, { recursive: true });
await build({
  entryPoints: ['src/main.js'],
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['chrome70'],
  outfile: out + '/game.js',
  legalComments: 'none',
});
copyFileSync('index.html', out + '/index.html');
copyFileSync('logo.jpg', out + '/logo.jpg');
console.log('built ->', out);

import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// 開発中は /api を手元の Worker（worker/ で npm run dev）に中継する。
// Worker を動かしていなければ、データは端末内にだけ保存される。
const proxy = { '/api': process.env.API_PROXY ?? 'http://localhost:8787' };

/** Service Worker に、今回作ったファイルの一覧と版の印を書き込む */
const serviceWorker = (): Plugin => ({
  name: 'service-worker',
  apply: 'build',
  writeBundle({ dir = 'dist' }, bundle) {
    const files = Object.keys(bundle).filter((name) => name.startsWith('assets/')).map((name) => `/${name}`).sort();
    const path = join(dir, 'sw.js');
    const template = readFileSync(path, 'utf8');
    const version = createHash('sha256').update(template).update(readFileSync(join(dir, 'index.html'))).update(files.join()).digest('hex').slice(0, 12);
    const output = template.replace('__VERSION__', version).replace("['__BUILD_FILES__']", JSON.stringify(files));
    if (output.includes('__VERSION__') || output.includes('__BUILD_FILES__')) throw new Error('sw.js に版の印を書き込めませんでした');
    writeFileSync(path, output);
  },
});

export default defineConfig({
  plugins: [react(), serviceWorker()],
  server: { proxy },
  preview: { proxy },
});

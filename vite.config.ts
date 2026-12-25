import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// 開発中は /api を手元の Worker（worker/ で npm run dev）に中継する。
// Worker を動かしていなければ、データは端末内にだけ保存される。
const proxy = { '/api': process.env.API_PROXY ?? 'http://localhost:8787' };

export default defineConfig({
  plugins: [react()],
  server: { proxy },
  preview: { proxy },
});

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { viteTargetPlugin } from '../_system/studio/viteTargetPlugin.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const target = (process.env.PLAYSHIP_TARGET || 'web') as 'web' | 'taptap' | 'toy';
const targetDir = target === 'taptap' ? 'taptap-play' : target === 'toy' ? 'bilibili-toy' : '';
const rootDir = targetDir ? path.resolve(__dirname, targetDir) : __dirname;

export default defineConfig({
  root: rootDir,
  base: './',
  publicDir: path.resolve(__dirname, 'public'),
  plugins:
    target === 'web'
      ? []
      : [
          viteTargetPlugin({
            target,
            disableExternalShare: true,
            stripJunk: ['card-pig-highway.webp'],
          }),
        ],
  build: {
    target: 'es2022',
    outDir: path.resolve(rootDir, 'dist'),
    emptyOutDir: true,
    sourcemap: false,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three/build/')) return 'three';
          if (id.includes('node_modules/three/examples/jsm/loaders/')) return 'three-loaders';
          if (id.includes('node_modules/three/examples/jsm/libs/')) return 'three-loaders';
          return undefined;
        },
      },
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
});

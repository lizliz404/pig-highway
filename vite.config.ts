import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    outDir: 'dist',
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

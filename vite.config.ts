import { defineConfig } from 'vite';

export default defineConfig({
  server: { port: 4180, strictPort: true, allowedHosts: ['.trycloudflare.com', '.loca.lt'] },
  preview: { port: 4180, strictPort: true, allowedHosts: ['.trycloudflare.com', '.loca.lt'] },
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 2200,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/three/')) return 'three';
          if (id.includes('@dimforge/rapier3d-compat/')) return 'physics';
        },
      },
    },
  },
});

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // The local media backend (server/) handles video upscaling and offline
  // text-to-speech. Proxying it under /media keeps the browser on one origin:
  // the preview is served from a different host than the sandbox, so a browser
  // calling http://127.0.0.1:5174 directly would hit the user's own machine.
  server: {
    host: '0.0.0.0',
    port: 4173,
    strictPort: true,
    allowedHosts: true,
    proxy: {
      // Anchored to /media/api so it cannot swallow /mediapipe/* model assets.
      '/media/api': {
        target: 'http://127.0.0.1:5174',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/media/, ''),
      },
    },
  },
  preview: {
    host: '0.0.0.0',
    port: 4173,
    strictPort: true,
    allowedHosts: true,
    proxy: {
      // Anchored to /media/api so it cannot swallow /mediapipe/* model assets.
      '/media/api': {
        target: 'http://127.0.0.1:5174',
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/media/, ''),
      },
    },
  },
  optimizeDeps: {
    exclude: ['@huggingface/transformers'],
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 4096,
  },
});

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react()],
  // The server's content policy allows nothing inline and only same-origin files.
  build: { assetsInlineLimit: 0, target: 'es2022', chunkSizeWarningLimit: 1500 },
  worker: { format: 'es' },
});

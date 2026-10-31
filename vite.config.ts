import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { renderServerPlugin } from './server/renderPlugin.ts';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    renderServerPlugin(),
  ],
  server: {
    port: 3000,
  },
});

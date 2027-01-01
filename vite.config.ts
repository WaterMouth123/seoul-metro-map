import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Relative base path so assets load cleanly on GitHub Pages (/seoul-metro-map/) and local dev
export default defineConfig({
  base: './',
  plugins: [react()],
});

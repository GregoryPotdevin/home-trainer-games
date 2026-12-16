import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Relative base ensures assets resolve cleanly on both localhost and GitHub Pages (/home-trainer-games/)
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    target: 'es2022',
  },
});

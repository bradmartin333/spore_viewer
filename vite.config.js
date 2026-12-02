import { defineConfig } from 'vite';

export default defineConfig({
  // Relative base so the build works on GitHub Pages under /spore_viewer/
  // as well as at a domain root or when opened from any sub-path.
  base: './',
  test: {
    environment: 'node',
  },
});

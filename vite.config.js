import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8'));

export default defineConfig({
  // Relative base so the build works on GitHub Pages under /spore_viewer/
  // as well as at a domain root or when opened from any sub-path.
  base: './',
  plugins: [
    {
      // Replaces %APP_VERSION% in index.html with the package.json version.
      name: 'app-version',
      transformIndexHtml: (html) => html.replaceAll('%APP_VERSION%', version),
    },
  ],
  test: {
    environment: 'node',
  },
});

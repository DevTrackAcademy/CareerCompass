/**
 * Build of the DevTrack V2 web app (mega mission 26). Separate from vite.config.ts, which builds V1 and is unchanged.
 *
 *   node node_modules/vite/bin/vite.js build --config vite.v2.config.ts
 *
 * Output: dist-v2/ (ignored by Git), served by src/v2/cli/server.ts. It never writes to V1's dist/.
 */
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const path = (p: string): string => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  root: path('./src/v2/web'),
  // No environment value may reach the browser bundle by accident.
  envPrefix: 'DEVTRACK_PUBLIC_NONE_',
  envDir: false,
  // Only for working on the page. Without this list Vite hands out the whole project, draft questions included (M50).
  server: { host: '127.0.0.1', fs: { allow: [path('./src/v2/web'), path('./node_modules')] } },
  preview: { host: '127.0.0.1' },
  plugins: [react()],
  build: { outDir: path('./dist-v2'), emptyOutDir: true, sourcemap: false, target: 'es2022' },
});

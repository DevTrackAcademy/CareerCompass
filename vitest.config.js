import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Neon's SDK imports "next/headers" without ".js", which Next.js resolves and plain Node.js does not.
    server: { deps: { inline: [/@neon\/auth/] } },
  },
});

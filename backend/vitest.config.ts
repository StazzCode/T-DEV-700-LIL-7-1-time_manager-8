import { defineConfig } from 'vitest/config';
import tsconfigPaths from 'vite-tsconfig-paths';

export default defineConfig({
  // Resolves the path aliases declared in tsconfig.json, including the ones
  // added by `nest g library`.
  plugins: [tsconfigPaths()],
  test: {
    globals: true,
    root: './',
    projects: [
      { extends: true, test: { name: 'unit', include: ['src/**/*.spec.ts'] } },
      // Needs DATABASE_URL pointing at a database with the contract applied.
      {
        extends: true,
        test: { name: 'e2e', include: ['test/**/*.e2e-spec.ts'] },
      },
    ],
    coverage: {
      // Count untested files too, not only the ones a spec imports.
      include: ['src/**'],
      exclude: [
        'src/**/*.spec.ts',
        'src/prisma/contract.*', // generated
        'src/prisma/seed.ts', // demo data script
      ],
      reporter: ['text', 'html', 'json-summary'],
      thresholds: { lines: 80, branches: 70 },
    },
  },
});

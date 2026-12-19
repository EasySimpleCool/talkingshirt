import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: 'unit',
          include: ['netlify/**/*.test.js', 'scripts/**/*.test.js'],
          environment: 'node',
        },
      },
    ],
  },
});

import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    // Bound concurrent jsdom instances on memory-constrained development machines.
    maxWorkers: 2,
    globals: true,
    setupFiles: ['./tests/setup.js'],
    include: ['tests/components/**/*.test.jsx'],
    css: false,
  },
});

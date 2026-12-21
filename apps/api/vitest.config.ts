import swc from 'unplugin-swc';
import { defineConfig } from 'vitest/config';

const plugins = [swc.vite({ module: { type: 'es6' } })];

export default defineConfig({
  test: {
    projects: [
      { plugins, test: { name: 'unit', include: ['src/**/*.spec.ts'] } },
      {
        plugins,
        test: {
          name: 'integration',
          include: ['test/**/*.test.ts'],
          // Comparten una base: la tabla de prueba no debe existir al revisar el catálogo.
          fileParallelism: false,
          setupFiles: ['test/setup-env.ts'],
          globalSetup: ['test/global-setup.ts'],
        },
      },
    ],
  },
});

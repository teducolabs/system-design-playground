/// <reference types="vitest/config" />
import path from 'path';
import { defineConfig, loadEnv, searchForWorkspaceRoot } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');
    return {
      server: {
        port: 3000,
        host: '0.0.0.0',
        fs: {
          // The catalog shared with the backend lives in src/shared, outside the frontend folder
          allow: [searchForWorkspaceRoot(process.cwd()), path.resolve(__dirname, '../../shared')],
        },
      },
      plugins: [react()],
      define: {
        'process.env.API_KEY': JSON.stringify(env.GEMINI_API_KEY),
        'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY)
      },
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      },
      test: {
        include: ['**/*.test.ts'],
        // exportK6.test.ts was written for jest and has never run (the repo has no test runner yet);
        // one case in it is out of date with the current code - fix it separately before re-enabling
        exclude: ['node_modules/**', 'dist/**'],
      }
    };
});

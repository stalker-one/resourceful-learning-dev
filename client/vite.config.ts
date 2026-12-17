import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

const here = path.dirname(fileURLToPath(import.meta.url));

// Every service reads the repository-root .env; Vite only exposes the VITE_* subset to the browser.
const envDir = path.resolve(here, '..');

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, envDir);
  const useRemoteInDev = env.VITE_USE_REMOTE_API === 'true';
  const apiBase = (mode === 'development' && !useRemoteInDev)
    ? (env.VITE_APP_DEV_API_URL || 'http://localhost:5002/api')
    : (env.VITE_APP_API_URL || 'http://localhost:5002/api');
  const apiOrigin = apiBase.replace(/\/api\/?$/, '');
  return {
    envDir,
    plugins: [react()],
    resolve: {
      alias: {
        '@': path.resolve(here, 'src'),
        '@contracts': path.resolve(here, 'src/contracts'),
      },
    },
    server: {
      allowedHosts: ['localhost', '127.0.0.1', 'learning.resourcefullearning.co.uk'],
      proxy: {
        '/api': {
          target: apiOrigin,
          changeOrigin: true,
        },
      },
      // In the container the source is a bind mount from the host, where inotify stays silent, so
      // the watcher polls. Polling everything (node_modules included) starves the transform
      // pipeline and turns a cold page load into tens of seconds — watch only what we edit.
      watch: {
        ignored: ['**/node_modules/**', '**/.git/**', '**/dist/**', '**/coverage/**', '**/.lighthouseci/**'],
      },
      // Transform the shell and the routes people land on before the browser asks for them.
      warmup: {
        clientFiles: [
          './index.html',
          './src/main.tsx',
          './src/App.tsx',
          './src/core/shell/**/*.tsx',
          './src/ui/**/*.tsx',
          './src/features/skill-quest/**/*.tsx',
          './src/features/worksheet-builder/**/*.tsx',
        ],
      },
    },
    // Pre-bundle the heavy dependencies once instead of serving hundreds of small ESM files.
    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        'react-router-dom',
        '@tanstack/react-query',
        'react-icons/io5',
        'katex',
      ],
    },
  };
});

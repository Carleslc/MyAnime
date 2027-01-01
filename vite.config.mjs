import { cp } from 'node:fs/promises';
import { resolve } from 'node:path';
import { defineConfig, loadEnv } from 'vite';
import vue from '@vitejs/plugin-vue';
import { quasar, transformAssetUrls } from '@quasar/vite-plugin';

export default defineConfig(({ mode }) => ({
  define: {
    'import.meta.env.ANILIST_CLIENT_ID': JSON.stringify(
      loadEnv(mode, resolve('.'), 'ANILIST_CLIENT_ID').ANILIST_CLIENT_ID || '',
    ),
  },
  plugins: [
    vue({ template: { transformAssetUrls } }),
    quasar({ sassVariables: 'src/css/quasar.variables.scss' }),
    {
      name: 'copy-legacy-site',
      apply: 'build',
      writeBundle({ dir }) {
        return cp('old', resolve(dir, 'old'), { recursive: true });
      },
    },
  ],
  resolve: { alias: { '@': resolve('src'), src: resolve('src') } },
  // The MyAnimeList proxy allows the exact origin http://localhost:8080.
  server: { host: 'localhost', port: 8080, strictPort: true, proxy: { '/calendar': 'http://127.0.0.1:3000' } },
  preview: { host: 'localhost', port: 8080, strictPort: true },
  build: { outDir: 'dist/spa' },
}));

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react-swc';
import { existsSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { defineConfig } from 'vite';

const here = import.meta.dirname;
const src = resolve(here, 'src');
const client = resolve(here, 'vendor/sharkord/client');
const SHARED = '\0shared:';

// the app has these, see ui/src/extensions/sdk.js in sharkord-client-desktop
const MODULES = [
  'react',
  'react/jsx-runtime',
  'react-dom',
  'i18next',
  'react-i18next',
  'sonner',
  '@sharkord/ui',
  'sharkord-app'
];

const fromApp = {
  name: 'from-app',
  enforce: 'pre',
  resolveId: (source) => (MODULES.includes(source) ? SHARED + source : undefined),
  load: (id) =>
    id.startsWith(SHARED)
      ? {
          code: `const shared = window.__SHARKORD_APP__.modules[${JSON.stringify(id.slice(SHARED.length))}];
export default shared.default ?? shared;
export const __names = shared;`,
          syntheticNamedExports: '__names'
        }
      : undefined
};

// what the text field has around it, and what it does not need here
const REPLACED = new RegExp(
  `^@/(${[
    'features',
    'i18n',
    'lib/trpc',
    'helpers/get-file-url',
    'hooks/use-upload-files',
    'components/voice-provider',
    'components/fullscreen-image',
    'components/dialogs/dialogs',
    'components/plugin-slot-renderer',
    'components/command-arg-control',
    'components/(channel|mention|role-mention)-chip',
    'components/user-avatar',
    'components/channel-view/text/(users-typing|overrides|hooks)'
  ].join('|')})(/|$)`
);

const findFile = (path) =>
  ['', '.ts', '.tsx', '.js', '/index.ts', '/index.tsx']
    .map((ending) => path + ending)
    .find((file) => existsSync(file) && statSync(file).isFile());

// how the parts taken over from Sharkord's client are found
const sharkord = {
  name: 'sharkord',
  enforce: 'pre',
  resolveId(source, importer) {
    if (source === '@sharkord/shared') {
      return resolve(src, 'app/shared.js');
    }

    const isInClient = importer?.startsWith(`${client}/`);

    if (source === '@tiptap/starter-kit' && isInClient) {
      return resolve(src, 'starter-kit.js');
    }

    const name =
      source.startsWith('.') && isInClient
        ? resolve(dirname(importer), source).replace(`${client}/`, '@/')
        : source;

    if (REPLACED.test(name)) {
      return resolve(src, 'sharkord.jsx');
    }

    return source.startsWith('@/') ? findFile(resolve(client, source.slice(2))) : undefined;
  }
};

export default defineConfig({
  root: src,
  base: './',
  define: { 'process.env.NODE_ENV': '"production"' },
  plugins: [fromApp, sharkord, react(), tailwindcss()],
  build: {
    target: 'chrome120',
    outDir: resolve(here, 'dist'),
    emptyOutDir: true,
    chunkSizeWarningLimit: 2000,
    cssCodeSplit: false,
    assetsInlineLimit: Number.MAX_SAFE_INTEGER,
    lib: {
      entry: resolve(src, 'index.jsx'),
      formats: ['es'],
      fileName: 'index',
      cssFileName: 'style'
    },
    // the app takes files without folders and with simple names only
    rollupOptions: { output: { chunkFileNames: '[name]-[hash].js', hashCharacters: 'hex' } }
  }
});

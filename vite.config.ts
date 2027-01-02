import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { fileURLToPath, URL } from 'node:url';

// BASE_PATH is set for GitHub Pages (e.g. /Protein-app/); defaults to / everywhere else.
const base = process.env.BASE_PATH ?? '/';

// Public Supabase settings. Accept our own names, or the ones Vercel's Supabase
// integration creates (SUPABASE_URL / SUPABASE_ANON_KEY / NEXT_PUBLIC_*).
const env = process.env;
// Vercel's Supabase integration may add a custom prefix (e.g. STORAGE_SUPABASE_URL), so match by suffix.
const bySuffix = (...suffixes: string[]) => {
  for (const sfx of suffixes) {
    const key = Object.keys(env).sort((a, b) => a.length - b.length).find((k) => k.endsWith(sfx) && env[k]);
    if (key) return env[key]!;
  }
  return '';
};
const supabaseUrl = env.VITE_SUPABASE_URL || bySuffix('SUPABASE_URL');
// Only public keys — never the service-role/secret key.
const supabaseAnon = env.VITE_SUPABASE_ANON_KEY || bySuffix('SUPABASE_ANON_KEY', 'SUPABASE_PUBLISHABLE_KEY');

// NATIVE=1 builds the screens that go inside the iPhone and Android apps (npm run build:app).
const native = env.NATIVE === '1';

export default defineConfig({
  base,
  ...(native && { build: { outDir: 'dist-app', emptyOutDir: true } }),
  define: {
    __NATIVE__: JSON.stringify(native),
    'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(supabaseUrl),
    'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(supabaseAnon),
    __APP_VERSION__: JSON.stringify(process.env.npm_package_version ?? '1.0.0'),
    // Which build is running (shown under Profile), so it's easy to tell whether the latest update arrived.
    __BUILD_ID__: JSON.stringify(`${(process.env.VERCEL_GIT_COMMIT_SHA ?? '').slice(0, 7) || 'local'} · ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`),
  },
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  plugins: [
    react(),
    native && { name: 'phone-app-start', transformIndexHtml: { order: 'pre' as const, handler: (html: string) => html.replace('/src/main.tsx', '/src/native/main.ts').replace(/\s*<link rel="manifest"[^>]*>/, '') } },
    // The newest app at an address every installed version lets through to the internet (see public/app-signin-update.js).
    !native && { name: 'open-newest', enforce: 'post' as const, generateBundle(this: { emitFile: (f: object) => void }, _o: unknown, bundle: Record<string, { source?: unknown }>) {
      const html = String(bundle['index.html']?.source ?? '');
      if (!html.includes('<head>')) throw new Error('open-newest: no index.html to copy');
      // Go to the page asked for, and take the food files from the internet too: the saved ones belong to the old version.
      const first = `<script>(function(){var h=location.hash.slice(1);history.replaceState(null,'',/^[a-z-]{1,30}$/.test(h)?'/'+h:'/');var f=window.fetch;window.fetch=function(u,o){if(typeof u==='string'&&/^\\/data\\/[^?]+$/.test(u))u+='?newest=1';return f.call(window,u,o)}})()</script>`;
      this.emitFile({ type: 'asset', fileName: 'app-signin-open.html', source: html.replace('<head>', () => `<head>${first}`).replace(/((?:src|href)=")\/assets\//g, '$1/newest/assets/') }); // own address (vercel.json): a browser makes the same file wait behind a hung download
    } },
    VitePWA({
      disable: native, // the phone app's files are already on the phone
      registerType: 'prompt',
      injectRegister: false,
      includeAssets: ['icons/icon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'Nutivili AI — nutrition, precisely',
        short_name: 'Nutivili AI',
        description: 'Snap or weigh your food and track calories, protein and nutrients — foods from around the world, from official food composition tables.',
        id: base,
        categories: ['health', 'fitness', 'food'],
        // Long-press the app icon for these.
        shortcuts: [
          { name: 'Snap a meal', short_name: 'Snap', url: `${base}snap`, icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
          { name: 'Add food', short_name: 'Add food', url: `${base}add`, icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
          { name: 'Scan a barcode', short_name: 'Barcode', url: `${base}barcode`, icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
          { name: 'My progress', short_name: 'Progress', url: `${base}progress`, icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] },
        ],
        theme_color: '#F6F8F7',
        background_color: '#F6F8F7',
        display: 'standalone',
        orientation: 'portrait',
        start_url: base,
        scope: base,
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,json}'],
        globIgnores: ['notify.js', 'app-signin-update.*', 'app-signin-open.html'], // the update page must always come from the internet
        maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
        navigateFallback: `${base}index.html`,
        navigateFallbackDenylist: [/^\/app-signin/], // must reach the real page, with its one-time code
        importScripts: ['notify.js'],
        // The library's photographs: kept once seen, so a guide you've opened still has its picture offline.
        runtimeCaching: [{ urlPattern: /\/wellness\/[\w-]+\.webp$/, handler: 'CacheFirst', options: { cacheName: 'wellness-photos', expiration: { maxEntries: 300 }, cacheableResponse: { statuses: [200] } } }],
      },
    }),
  ],
  test: { environment: 'node' },
} as never);

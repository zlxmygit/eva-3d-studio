import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

const isSpectrum = (id?: string) => !!id && /@react-spectrum[\\/]s2/.test(id);

// Spectrum 2's Provider renders an internal <Fonts> that preloads Adobe Clean
// from use.typekit.net (licensed for Adobe products only) and imports
// @font-faces pointing there. Swap it for nothing, in the app build and in the
// dev server's dependency pre-bundling alike.
const fontsStub = fileURLToPath(new URL('./src/lib/spectrumNoAdobeFonts.ts', import.meta.url));
const noAdobeFonts = {
  name: 'eva-no-adobe-fonts',
  enforce: 'pre' as const,
  resolveId(source: string, importer?: string) {
    if (isSpectrum(importer) && /^\.\/Fonts\.(mjs|cjs)$/.test(source)) return fontsStub;
    return null;
  },
};

export default defineConfig({
  plugins: [noAdobeFonts, react(), tailwindcss()],
  optimizeDeps: { rolldownOptions: { plugins: [noAdobeFonts] } },
  server: { port: 5173 },
  build: {
    target: 'es2022',
    sourcemap: false,
    chunkSizeWarningLimit: 1600,
  },
});

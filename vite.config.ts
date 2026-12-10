import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import * as esbuild from 'esbuild';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
    base: './',
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
      // Generates a self-contained, zero-Node.js HTML file (deskkit.html)
      // that works directly in any browser without a build tool or server.
      {
        name: 'generate-standalone-html',
        apply: 'build',
        async closeBundle(error?: Error): Promise<void> {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, 'dist');
          const assetsDir = path.join(distDir, 'assets');
          if (!fs.existsSync(assetsDir)) return;

          const files = fs.readdirSync(assetsDir);
          const cssFile = files.find((f) => f.endsWith('.css'));
          const cssContent = cssFile
            ? fs.readFileSync(path.join(assetsDir, cssFile), 'utf8').replace(/<\/style/gi, '<\\/style')
            : '';

          const bundled = await esbuild.build({
            entryPoints: [path.resolve(__dirname, 'src/main.tsx')],
            bundle: true,
            minify: true,
            legalComments: 'none',
            format: 'iife',
            jsx: 'automatic',
            write: false,
            loader: {'.css': 'empty'},
            define: {
              'process.env.NODE_ENV': '"production"',
              'import.meta.env': '{}',
              'import.meta.url': '""',
            },
          });

          const jsContent = (bundled.outputFiles?.[0]?.text ?? '')
            .replace(/<!--/g, '\\x3c!--')
            .replace(/<script/gi, '\\x3cscript')
            .replace(/<\/script/gi, '<\\/script');
          if (!jsContent) return;

          const standaloneHtml = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>DeskKit — Offline Utility Suite</title>
    <meta name="description" content="Self-contained offline utility tools running directly in your browser without Node.js or external servers." />
    <script>
      (function () {
        try {
          var stored = localStorage.getItem('deskkit-theme');
          var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
          if (stored === 'dark' || (!stored && prefersDark)) {
            document.documentElement.classList.add('dark');
          } else {
            document.documentElement.classList.remove('dark');
          }
        } catch (e) {}
      })();
    </script>
    <style>${cssContent}</style>
  </head>
  <body class="bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100 antialiased selection:bg-indigo-500/20 selection:text-indigo-700 dark:selection:text-indigo-300">
    <div id="root"></div>
    <script>${jsContent}</script>
  </body>
</html>
`;

          fs.writeFileSync(path.resolve(__dirname, 'deskkit.html'), standaloneHtml, 'utf8');
          fs.writeFileSync(path.join(distDir, 'deskkit.html'), standaloneHtml, 'utf8');
          const publicDir = path.resolve(__dirname, 'public');
          if (!fs.existsSync(publicDir)) {
            fs.mkdirSync(publicDir, {recursive: true});
          }
          fs.writeFileSync(path.join(publicDir, 'deskkit.html'), standaloneHtml, 'utf8');
        },
      },
    ],
    build: {
      rollupOptions: {
        output: {
          inlineDynamicImports: true,
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});

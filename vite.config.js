import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';
import { fileURLToPath } from 'url';

/**
 * A basic Vite plugin to inline HTML files using <include src="./components/foo.html"></include>
 */
function htmlIncludePlugin() {
  return {
    name: 'html-include',
    enforce: 'pre',
    buildStart() {
      const devDist = path.resolve(process.cwd(), 'dev-dist');
      if (!fs.existsSync(devDist)) {
        fs.mkdirSync(devDist, { recursive: true });
      }
    },
    handleHotUpdate({ file, server }) {
      if (file.endsWith('.html') && file.includes('components')) {
        server.ws.send({ type: 'full-reload', path: '*' });
      }
    },
    transformIndexHtml(html) {
      return html.replace(/<include\s+src="([^"]+)"><\/include>/g, (match, src) => {
        try {
          // Standardize on root-relative paths starting with /
          const cleanSrc = src.startsWith('/') ? src.slice(1) : src;
          const filePath = path.resolve(process.cwd(), cleanSrc);
          return fs.readFileSync(filePath, 'utf-8');
        } catch (e) {
          console.error(`Could not include file ${src} at resolved path ${path.resolve(process.cwd(), src)}`, e);
          return match;
        }
      });
    }
  };
}

/**
 * Vite plugin to handle local serverless /api/ routes in dev mode
 */
function apiMiddlewarePlugin() {
  return {
    name: 'api-middleware',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (req.url && req.url.startsWith('/api/')) {
          try {
            const parsedUrl = new URL(req.url, 'http://localhost');
            const route = parsedUrl.pathname.replace(/^\/api\//, '').split('/')[0];
            const query = Object.fromEntries(parsedUrl.searchParams.entries());
            const handlerFile = path.resolve(process.cwd(), `api/${route}.js`);
            if (fs.existsSync(handlerFile)) {
              const { default: handler } = await import(`file://${handlerFile}?t=${Date.now()}`);
              const mockReq = { method: req.method || 'GET', query, url: req.url, headers: req.headers };
              const mockRes = {
                setHeader: (k, v) => res.setHeader(k, v),
                json: (data) => {
                  res.setHeader('Content-Type', 'application/json');
                  res.end(JSON.stringify(data));
                },
                send: (data) => {
                  res.end(data);
                },
                status: (code) => {
                  res.statusCode = code;
                  return {
                    json: (data) => {
                      res.setHeader('Content-Type', 'application/json');
                      res.end(JSON.stringify(data));
                    },
                    send: (data) => {
                      res.end(data);
                    }
                  };
                }
              };
              await handler(mockReq, mockRes);
              return;
            }
          } catch (err) {
            console.error('Vite API middleware error:', err);
            res.statusCode = 500;
            res.end(JSON.stringify({ error: err.message }));
            return;
          }
        }
        next();
      });
    }
  };
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export default defineConfig({
  plugins: [
    htmlIncludePlugin(),
    apiMiddlewarePlugin(),
  ],
  server: {
    port: 5173
  },
  build: {
    modulePreload: false,
    outDir: 'dist',
    minify: 'terser',
    terserOptions: {
      compress: {
        drop_console: false, // keep console for dev experience easter egg
        drop_debugger: true,
        passes: 1,
      },
      mangle: true,
      format: {
        comments: false,
      }
    },
    cssCodeSplit: false, // false = single CSS bundle, avoids extra round-trips that hurt Speed Index
    chunkSizeWarningLimit: 500,
    rollupOptions: {
      input: {
        main: path.resolve(__dirname, 'index.html'),
        '404': path.resolve(__dirname, '404.html'),
        legaleaseai: path.resolve(__dirname, 'projects/legaleaseai.html'),
        pollpulse: path.resolve(__dirname, 'projects/pollpulse.html'),
        retenera: path.resolve(__dirname, 'projects/retenera.html'),
        devpulse: path.resolve(__dirname, 'projects/devpulse.html'),
        mogscope: path.resolve(__dirname, 'projects/mogscope.html'),
        asaaniyat: path.resolve(__dirname, 'projects/asaaniyat.html'),
        'ubit-gpa-calculator': path.resolve(__dirname, 'projects/ubit-gpa-calculator.html'),
        'wc-simulator': path.resolve(__dirname, 'projects/wc-simulator.html'),
        demo: path.resolve(__dirname, 'demo.html')
      },
      output: {
        // Code-split by module — keeps initial bundle minimal and prevents Three.js from blocking initial paint
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('three')) return 'vendor-three';
            if (id.includes('chart.js')) return 'vendor-chartjs';
            if (id.includes('gsap')) return 'vendor-gsap';
            return 'vendor';
          }
          if (id.includes('matrix-hero')) return 'matrix-hero';
          if (id.includes('section-visuals')) return 'section-visuals';
          if (id.includes('widgets')) return 'widgets';
          if (id.includes('twitter')) return 'twitter';
          if (id.includes('terminal')) return 'terminal';
          if (id.includes('webgl')) return 'webgl';
          if (id.includes('canvas') || id.includes('animations.js')) return 'visuals';
        },
        entryFileNames: 'assets/[name]-[hash].js',
        chunkFileNames: 'assets/[name]-[hash].js',
        assetFileNames: 'assets/[name]-[hash].[ext]',
      }
    }
  }
});

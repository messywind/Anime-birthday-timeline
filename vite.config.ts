import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

interface ProxyReq {
  url?: string;
}

interface ProxyRes {
  statusCode: number;
  setHeader: (name: string, value: string) => void;
  end: (chunk?: string | Uint8Array) => void;
}

function imageProxyPlugin(): Plugin {
  const handler = async (req: ProxyReq, res: ProxyRes, next: () => void) => {
    if (!req.url || !req.url.startsWith('/api/img-proxy')) {
      next();
      return;
    }

    try {
      const parsed = new URL(req.url, 'http://localhost');
      const targetUrl = parsed.searchParams.get('url');
      if (!targetUrl || !/^https?:\/\//i.test(targetUrl)) {
        res.statusCode = 400;
        res.end('Invalid url parameter');
        return;
      }

      const upstream = await fetch(targetUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
          Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
        },
        redirect: 'follow',
      });

      if (!upstream.ok) {
        res.statusCode = upstream.status;
        res.end(`Upstream error ${upstream.status}`);
        return;
      }

      const contentType = upstream.headers.get('content-type') || 'image/jpeg';
      const arrayBuf = await upstream.arrayBuffer();

      res.statusCode = 200;
      res.setHeader('Content-Type', contentType);
      res.setHeader('Access-Control-Allow-Origin', '*');
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.end(new Uint8Array(arrayBuf));
    } catch {
      res.statusCode = 502;
      res.end('Failed to fetch remote image');
    }
  };

  return {
    name: 'acg-image-proxy',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        void handler(req as unknown as ProxyReq, res as unknown as ProxyRes, next);
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        void handler(req as unknown as ProxyReq, res as unknown as ProxyRes, next);
      });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), imageProxyPlugin()],
  server: {
    port: 5173,
    host: true,
  },
});

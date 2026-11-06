import type { Plugin, ViteDevServer } from 'vite';
import fs from 'node:fs';
import path from 'node:path';

/**
 * The project's geojson folder (era borders), served at /geojson/ with a
 * list of its files at /geojson/index.json, so a story beat's "era 1938"
 * loads the borders without importing anything.
 */
function serveEraFolder(url: string, res: import('node:http').ServerResponse): boolean {
  if (!url.startsWith('/geojson/')) return false;
  const folder = path.join(process.cwd(), 'geojson');
  const name = decodeURIComponent(url.slice('/geojson/'.length).split('?')[0]);
  if (name === 'index.json') {
    const files = fs.existsSync(folder) ? fs.readdirSync(folder).filter((file) => file.toLowerCase().endsWith('.geojson')) : [];
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify(files));
    return true;
  }
  // Only plain file names from the folder itself.
  if (name !== path.basename(name) || !name.toLowerCase().endsWith('.geojson')) {
    res.statusCode = 400;
    res.end();
    return true;
  }
  const file = path.join(folder, name);
  if (!fs.existsSync(file)) {
    res.statusCode = 404;
    res.end();
    return true;
  }
  res.setHeader('Content-Type', 'application/geo+json');
  fs.createReadStream(file).pipe(res);
  return true;
}

const ROUTES: { prefix: string; module: string; handler: string }[] = [
  { prefix: '/api/render', module: '/server/renderApi.ts', handler: 'handleRenderRequest' },
  { prefix: '/api/media', module: '/server/mediaApi.ts', handler: 'handleMediaRequest' },
];

export function renderServerPlugin(): Plugin {
  return {
    name: 'automation-studio-render-server',
    apply: 'serve',
    configureServer(server: ViteDevServer) {
      server.middlewares.use((req, res, next) => {
        if (req.url && serveEraFolder(req.url, res)) return;
        const route = req.url ? ROUTES.find((entry) => req.url!.startsWith(entry.prefix)) : undefined;
        if (!route) {
          next();
          return;
        }
        void (async () => {
          try {
            const module = await server.ssrLoadModule(route.module);
            const handled = (await (module[route.handler] as (
              request: typeof req,
              response: typeof res,
            ) => Promise<boolean>)(req, res)) as boolean;
            if (!handled) res.statusCode = 404;
          } catch (error) {
            if (!res.headersSent) {
              res.statusCode = 500;
              res.setHeader('Content-Type', 'application/json');
              res.end(
                JSON.stringify({
                  error: `The local server failed to start: ${
                    error instanceof Error ? error.message : String(error)
                  }`,
                }),
              );
            }
          }
        })();
      });
    },
  };
}

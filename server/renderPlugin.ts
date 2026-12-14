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

/**
 * Terrain tiles made by scripts/terrain_tiles.py, served at /terrain/<zoom>/<x>/<y>.jpg with their list at
 * /terrain/index.json. Open to other origins, as a render's page is served from elsewhere and reads them.
 */
function serveTerrain(url: string, res: import('node:http').ServerResponse): boolean {
  if (!url.startsWith('/terrain/')) return false;
  const name = decodeURIComponent(url.slice('/terrain/'.length).split('?')[0]);
  res.setHeader('Access-Control-Allow-Origin', '*');
  // Only the list and tile files: digits for zoom, column and row.
  const ok = name === 'index.json' || /^\d{1,2}\/\d{1,6}\/\d{1,6}\.jpg$/.test(name);
  const file = path.join(process.cwd(), 'terrain', ...name.split('/'));
  if (!ok || !fs.existsSync(file)) {
    res.statusCode = ok ? 404 : 400;
    res.end();
    return true;
  }
  res.setHeader('Content-Type', name.endsWith('.json') ? 'application/json' : 'image/jpeg');
  res.setHeader('Cache-Control', 'max-age=86400');
  fs.createReadStream(file).pipe(res);
  return true;
}

/** Picture types the Edit page can pull in by name from the project's pictures/ folder. */
const PICTURE_TYPES: Record<string, string> = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.gif': 'image/gif' };

/**
 * The project's pictures/ folder, so a beat finds its pictures without uploading them one by one:
 * /pictures/ lists the files (name, bytes, modified time) and /pictures/<name> serves one.
 */
function servePictures(url: string, res: import('node:http').ServerResponse): boolean {
  if (url !== '/pictures' && !url.startsWith('/pictures/')) return false;
  const folder = path.join(process.cwd(), 'pictures');
  const name = decodeURIComponent(url.replace(/^\/pictures\/?/, '').split('?')[0]);
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store');
  const isPicture = (file: string) => Boolean(PICTURE_TYPES[path.extname(file).toLowerCase()]);
  if (name === '') {
    const files = fs.existsSync(folder)
      ? fs
          .readdirSync(folder, { withFileTypes: true })
          .filter((entry) => entry.isFile() && !entry.name.startsWith('.') && isPicture(entry.name))
          .map((entry) => {
            const stat = fs.statSync(path.join(folder, entry.name));
            return { name: entry.name, bytes: stat.size, modified: stat.mtimeMs };
          })
      : [];
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ files }));
    return true;
  }
  const file = path.join(folder, name);
  if (name.includes('/') || name.includes('\\') || name.startsWith('.') || !isPicture(name) || !file.startsWith(folder + path.sep) || !fs.existsSync(file)) {
    res.statusCode = 404;
    res.end();
    return true;
  }
  res.setHeader('Content-Type', PICTURE_TYPES[path.extname(name).toLowerCase()]);
  fs.createReadStream(file).pipe(res);
  return true;
}

const ROUTES: { prefix: string; module: string; handler: string }[] = [
  { prefix: '/api/render', module: '/server/renderApi.ts', handler: 'handleRenderRequest' },
  { prefix: '/api/media', module: '/server/mediaApi.ts', handler: 'handleMediaRequest' },
  { prefix: '/api/footage', module: '/server/mediaApi.ts', handler: 'handleFootageRequest' },
];

export function renderServerPlugin(): Plugin {
  return {
    name: 'automation-studio-render-server',
    apply: 'serve',
    configureServer(server: ViteDevServer) {
      server.middlewares.use((req, res, next) => {
        if (req.url && serveEraFolder(req.url, res)) return;
        if (req.url && serveTerrain(req.url, res)) return;
        if (req.url && servePictures(req.url, res)) return;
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

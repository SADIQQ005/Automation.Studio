import type { Plugin, ViteDevServer } from 'vite';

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

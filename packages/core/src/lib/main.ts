import { serve, type ServerType } from '@hono/node-server';
import type { Hono } from 'hono';

import { mergePierkoDefaults, type PierkoDefaultsOptions } from './config.ts';
import { initializeDatabase, type PierkoDatabaseOptions } from './database.ts';
import { initializeRouter, type PierkoRouterOptions } from './router/index.ts';
import { withCallerDirs } from './utils/index.ts';

export type PierkoOptions = {
  db?: PierkoDatabaseOptions;
  router?: PierkoRouterOptions;
  defaults?: PierkoDefaultsOptions;
  port?: number;
  hostname?: string;
};

export type PierkoInstance = {
  app: Hono;
  server: ServerType;
  port: number;
  close: () => Promise<void>;
};

const DEFAULT_PORT = 3000;

const parseEnvPort = () => {
  const raw = process.env.PORT?.trim();

  if (!raw) {
    return undefined;
  }

  const parsed = Number(raw);

  return Number.isInteger(parsed) && parsed >= 0 ? parsed : undefined;
};

/**
 * Initializes database (if configured) and returns the configured Hono app
 * without starting an HTTP listener. Useful for testing and custom runtimes.
 */
export const createPierkoApp = ({ db, defaults, router }: Omit<PierkoOptions, 'hostname' | 'port'> = {}) =>
  withCallerDirs(async () => {
    if (db) {
      await initializeDatabase(db);
    }

    return initializeRouter({ ...router, defaults: mergePierkoDefaults(defaults, router?.defaults) });
  });

/**
 * Initializes Pierko and starts the Node.js HTTP server.
 */
export const pierko = ({ hostname, port = parseEnvPort() ?? DEFAULT_PORT, ...createOptions }: PierkoOptions = {}) =>
  withCallerDirs(async () => {
    const app = await createPierkoApp(createOptions);

    const { assignedPort, server } = await new Promise<{ assignedPort: number; server: ServerType }>(
      (resolve, reject) => {
        const serverInstance = serve({ fetch: app.fetch, hostname, port }, ({ port: assignedPort }) => {
          serverInstance.off('error', reject);
          resolve({ server: serverInstance, assignedPort });
        });

        serverInstance.once('error', reject);
      },
    );

    const close = () =>
      new Promise<void>((resolve, reject) => {
        server.close((error) => {
          if (error) {
            reject(error);
            return;
          }

          resolve();
        });
      });

    return { app, close, port: assignedPort, server };
  });

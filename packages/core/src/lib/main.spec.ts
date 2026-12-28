import 'reflect-metadata';
import { afterEach, describe, expect, it, vi } from 'vitest';

const { initializeDatabaseMock } = vi.hoisted(() => ({
  initializeDatabaseMock: vi.fn(),
}));

vi.mock('./database.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./database.ts')>();
  return {
    ...actual,
    initializeDatabase: initializeDatabaseMock,
  };
});

import { Action, WithRoute } from './action/index.ts';
import { Entity, Property } from './entity/index.ts';
import { createPierkoApp, pierko } from './main.ts';
import { PierkoObject } from './object/index.ts';
import { Resolver } from './resolver/index.ts';

class PingResponse extends PierkoObject {
  @Property(() => String)
  pong!: string;
}

class PingAction extends Action.Returning(() => PingResponse, WithRoute('GET', '/')) {
  handle() {
    return PingResponse.create({ pong: 'ok' });
  }
}

class PingResolver extends Resolver() {
  ping = PingAction;
}

class BootEntity extends Entity() {
  @Property(() => String)
  label!: string;
}

describe('createPierkoApp and pierko bootstrap', () => {
  afterEach(() => {
    initializeDatabaseMock.mockReset();
  });

  it('creates a Hono app without database configuration and serves routes', async () => {
    const app = await createPierkoApp({
      router: { resolvers: [PingResolver], graphql: false },
    });

    expect(initializeDatabaseMock).not.toHaveBeenCalled();

    const response = await app.request('/ping');
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ pong: 'ok' });
  });

  it('initializes the database before mounting routes when db config is provided', async () => {
    initializeDatabaseMock.mockResolvedValue(undefined);

    const dbConfig = {
      entities: [BootEntity],
      mainSource: { type: 'postgres' as const, database: 'boot_test' },
    };

    const app = await createPierkoApp({
      db: dbConfig,
      router: { resolvers: [PingResolver], graphql: false },
    });

    expect(initializeDatabaseMock).toHaveBeenCalledOnce();
    expect(initializeDatabaseMock).toHaveBeenCalledWith(dbConfig);

    const response = await app.request('/ping');
    expect(response.status).toBe(200);
  });

  it('starts a live HTTP server with pierko(), reports the bound port, and shuts down cleanly via close()', async () => {
    const instance = await pierko({
      port: 0,
      hostname: '127.0.0.1',
      router: { resolvers: [PingResolver], graphql: false },
    });

    try {
      expect(instance.port).toBeGreaterThan(0);

      const response = await fetch(`http://127.0.0.1:${instance.port}/ping`);
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ pong: 'ok' });
    } finally {
      await instance.close();
    }
  });
});

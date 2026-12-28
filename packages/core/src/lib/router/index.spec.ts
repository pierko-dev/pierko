import 'reflect-metadata';
import { afterEach, describe, expect, it, vi } from 'vitest';

const { importFolderMock } = vi.hoisted(() => ({
  importFolderMock: vi.fn(),
}));

vi.mock('../utils/index.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../utils/index.ts')>();
  return {
    ...actual,
    importFolder: importFolderMock,
  };
});

import { Action, WithRoute } from '../action/index.ts';
import { Property } from '../entity/index.ts';
import { NotFoundError } from '../errors.ts';
import { PierkoObject } from '../object/index.ts';
import { Resolver } from '../resolver/index.ts';

import { initializeRouter, loadResolvers } from './index.ts';

class RouterPing extends PierkoObject {
  @Property(() => String)
  status!: string;
}

describe('loadResolvers', () => {
  afterEach(() => {
    importFolderMock.mockReset();
  });

  it('filters imported module exports to only PierkoResolver classes and deduplicates re-exports', async () => {
    class FirstResolver extends Resolver() {}
    class SecondResolver extends Resolver() {}
    class PlainHelper {}

    importFolderMock.mockResolvedValue([
      { FirstResolver, PlainHelper, someNumber: 42 },
      { default: SecondResolver, FirstResolver, noop: () => undefined },
    ]);

    const resolvers = await loadResolvers('/virtual/resolvers');

    expect(importFolderMock).toHaveBeenCalledWith('/virtual/resolvers');
    expect(resolvers).toEqual([FirstResolver, SecondResolver]);
  });

  it('returns an empty array when no resolver classes are exported', async () => {
    importFolderMock.mockResolvedValue([{ notAResolver: 'value' }]);

    expect(await loadResolvers('/virtual/empty')).toEqual([]);
  });
});

describe('initializeRouter', () => {
  afterEach(() => {
    importFolderMock.mockReset();
  });

  it('mounts REST and GraphQL together, skips empty resolvers, and formats HttpErrors while masking unhandled errors as 500', async () => {
    class PingAction extends Action.Returning(() => RouterPing, WithRoute('GET', '/ping')) {
      handle() {
        return RouterPing.create({ status: 'ok' });
      }
    }

    class MissingAction extends Action.Returning(() => RouterPing, WithRoute('GET', '/missing')) {
      handle(): RouterPing {
        throw new NotFoundError('Resource gone');
      }
    }

    class ExplodeAction extends Action(WithRoute('GET', '/explode')) {
      handle() {
        throw new Error('secret database password leaked');
      }
    }

    class EmptyResolver extends Resolver() {}

    class SystemResolver extends Resolver() {
      getPing = PingAction;
      getMissing = MissingAction;
      explode = ExplodeAction;
    }

    const app = await initializeRouter({
      resolvers: [EmptyResolver, SystemResolver],
      graphql: { endpoint: '/api/gql' },
    });

    const restPing = await app.request('/system/ping');
    expect(restPing.status).toBe(200);
    expect(await restPing.json()).toEqual({ status: 'ok' });

    const missingRes = await app.request('/system/missing');
    expect(missingRes.status).toBe(404);
    expect(await missingRes.json()).toEqual({ error: 'Resource gone', code: 'NOT_FOUND' });

    const explodeRes = await app.request('/system/explode');
    expect(explodeRes.status).toBe(500);
    expect(await explodeRes.json()).toEqual({ error: 'Internal Server Error' });

    const gqlPing = await app.request('/api/gql', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query: '{ getPing { status } }' }),
    });
    expect(gqlPing.status).toBe(200);
    expect(await gqlPing.json()).toEqual({ data: { getPing: { status: 'ok' } } });
  });

  it('auto-loads resolvers when given a directory path string', async () => {
    class StatusAction extends Action.Returning(() => RouterPing, WithRoute('GET', '/status')) {
      handle() {
        return RouterPing.create({ status: 'loaded' });
      }
    }

    class LoadedResolver extends Resolver() {
      getStatus = StatusAction;
    }

    importFolderMock.mockResolvedValue([{ LoadedResolver }]);

    const app = await initializeRouter({
      resolvers: '/virtual/dir-resolvers',
      graphql: false,
    });

    expect(importFolderMock).toHaveBeenCalledWith('/virtual/dir-resolvers');
    const res = await app.request('/loaded/status');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'loaded' });
  });
});

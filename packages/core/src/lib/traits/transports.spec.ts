import 'reflect-metadata';
import { describe, expect, it } from 'vitest';

import { Action, getActionMetadata, WithMethod, WithOperation, WithRoute } from '../action/index.ts';
import { Entity, Property } from '../entity/index.ts';
import { createPierkoApp } from '../main.ts';
import { PierkoObject } from '../object/index.ts';
import { Resolver } from '../resolver/index.ts';

import { getResolverTransports, WithTransports } from './transports.ts';

class TransportItem extends PierkoObject {
  @Property(() => String)
  label!: string;
}

describe('WithTransports', () => {
  it('records explicit transports on Actions and Resolvers (deduplicated) and rejects empty lists', () => {
    expect(() => WithTransports()).toThrow('requires at least one transport');

    class GraphqlOnlyAction extends Action(WithOperation('query'), WithTransports('graphql', 'graphql')) {
      handle() {
        // noop
      }
    }

    const meta = getActionMetadata(GraphqlOnlyAction);
    expect(meta.transports).toEqual(['graphql']);
    expect(meta.hasExplicitTransports).toBe(true);

    class BaseTransportResolver extends Resolver(WithTransports('rest')) {}
    class DerivedTransportResolver extends Resolver(WithTransports('rest'), WithTransports('graphql')) {}
    class PlainResolver extends Resolver() {}

    expect(getResolverTransports(BaseTransportResolver)).toEqual(['rest']);
    expect(getResolverTransports(DerivedTransportResolver)).toEqual(['graphql']);
    expect(getResolverTransports(PlainResolver)).toBeUndefined();
  });

  it('filters REST and GraphQL routes per Action and Resolver and omits GraphQL when all actions are REST-only', async () => {
    class RestOnlyWebhookAction extends Action(WithRoute('POST', '/webhook'), WithTransports('rest')) {
      handle() {
        // noop -> 204
      }
    }

    class GraphqlOnlyStatsAction extends Action.Returning(
      () => TransportItem,
      WithOperation('query'),
      WithTransports('graphql'),
    ) {
      handle() {
        return TransportItem.create({ label: 'gql-only' });
      }
    }

    class MixedResolver extends Resolver() {
      webhook = RestOnlyWebhookAction;
      internalStats = GraphqlOnlyStatsAction;
    }

    const mixedApp = await createPierkoApp({
      router: { resolvers: [MixedResolver] },
    });

    expect((await mixedApp.request('/mixed/webhook', { method: 'POST' })).status).toBe(204);
    expect((await mixedApp.request('/mixed')).status).toBe(404);

    const gqlRes = await mixedApp.request('/graphql', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        query: `{
          internalStats { label }
          __schema { mutationType { fields { name } } }
        }`,
      }),
    });
    expect(await gqlRes.json()).toEqual({
      data: {
        internalStats: { label: 'gql-only' },
        __schema: { mutationType: null },
      },
    });

    class PingAction extends Action(WithMethod('POST')) {
      handle() {
        // noop
      }
    }
    class RestOnlyResolver extends Resolver(WithTransports('rest')) {
      ping = PingAction;
    }

    const restOnlyApp = await createPierkoApp({
      router: { resolvers: [RestOnlyResolver] },
    });

    expect((await restOnlyApp.request('/rest-only', { method: 'POST' })).status).toBe(204);
    expect((await restOnlyApp.request('/graphql', { method: 'POST' })).status).toBe(404);
  });

  it('enforces Resolver/Action-only target typing at compile time', () => {
    // @ts-expect-error WithTransports is for Resolvers and Actions, not Entities
    const _badEntity = () => Entity(WithTransports('rest'));

    expect(typeof _badEntity).toBe('function');
  });
});

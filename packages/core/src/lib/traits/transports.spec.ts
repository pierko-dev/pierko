import 'reflect-metadata';
import { describe, expect, it } from 'vitest';

import {
  Action,
  getActionMetadata,
  WithDefaultValue,
  WithDescription,
  WithGraphQL,
  WithGraphQLInput,
  WithMethod,
  WithNullable,
  WithOperation,
  WithPath,
  WithQuery,
  WithREST,
  WithRoute,
  WithSchemaName,
  WithStatusCode,
} from '../action/index.ts';
import { Entity, Property } from '../entity/index.ts';
import { createPierkoApp } from '../main.ts';
import { PierkoObject } from '../object/index.ts';
import { discoverResolverActions, Resolver } from '../resolver/index.ts';

import { WithCacheControl, WithResponseHeaders } from './response.ts';
import { getResolverAddedTransports, getResolverTransports, WithTransports } from './transports.ts';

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

  it('auto-opts into transports additively from transport-specific traits while keeping WithTransports strictly explicit', () => {
    class RestViaTrait extends Action.Returning(() => TransportItem, WithREST()) {
      handle() {
        return TransportItem.create({ label: 'rest' });
      }
    }

    class RestViaShorthand extends Action.Returning(() => TransportItem, WithQuery('q'), WithStatusCode(200)) {
      @Property(() => String, { nullable: true })
      q?: string | null;

      handle() {
        return TransportItem.create({ label: 'rest-shorthand' });
      }
    }

    class GraphqlViaTrait extends Action.Returning(() => TransportItem, WithGraphQL({ operation: 'query' })) {
      handle() {
        return TransportItem.create({ label: 'gql' });
      }
    }

    class GraphqlViaShorthand extends Action.Returning(
      () => TransportItem,
      WithSchemaName('customItem'),
      WithGraphQLInput(false),
      WithDefaultValue(null),
    ) {
      handle() {
        return TransportItem.create({ label: 'gql-shorthand' });
      }
    }

    class DualViaTraits extends Action.Returning(() => TransportItem, WithREST({ path: '/dual' }), WithGraphQL()) {
      handle() {
        return TransportItem.create({ label: 'dual' });
      }
    }

    class ExplicitBeforeTrait extends Action.Returning(() => TransportItem, WithTransports('rest'), WithGraphQL()) {
      handle() {
        return TransportItem.create({ label: 'explicit-before' });
      }
    }

    class ExplicitAfterTrait extends Action.Returning(() => TransportItem, WithGraphQL(), WithTransports('rest')) {
      handle() {
        return TransportItem.create({ label: 'explicit-after' });
      }
    }

    class AgnosticOnly extends Action.Returning(
      () => TransportItem,
      WithNullable(),
      WithDescription('No transport traits'),
      WithResponseHeaders({ 'x-test': '1' }),
      WithCacheControl('no-store'),
    ) {
      handle() {
        return null;
      }
    }

    class OptInResolver extends Resolver() {
      getRest = RestViaTrait;
      getRestShorthand = RestViaShorthand;
      getGraphql = GraphqlViaTrait;
      getGraphqlShorthand = GraphqlViaShorthand;
      getDual = DualViaTraits;
      getExplicitBefore = ExplicitBeforeTrait;
      getExplicitAfter = ExplicitAfterTrait;
    }

    const discovered = new Map(
      discoverResolverActions(OptInResolver, new OptInResolver(), { transports: [] }).map((action) => [
        action.name,
        action.transports,
      ]),
    );

    expect(discovered.get('getRest')).toEqual(['rest']);
    expect(discovered.get('getRestShorthand')).toEqual(['rest']);
    expect(discovered.get('getGraphql')).toEqual(['graphql']);
    expect(discovered.get('getGraphqlShorthand')).toEqual(['graphql']);
    expect(discovered.get('getDual')).toEqual(['rest', 'graphql']);
    // Explicit WithTransports defines exact transports regardless of order relative to transport traits
    expect(discovered.get('getExplicitBefore')).toEqual(['rest']);
    expect(discovered.get('getExplicitAfter')).toEqual(['rest']);

    // Transport-agnostic traits do not opt into any transport under defaults.transports: []
    class AgnosticResolver extends Resolver() {
      getAgnostic = AgnosticOnly;
    }

    expect(() => discoverResolverActions(AgnosticResolver, new AgnosticResolver(), { transports: [] })).toThrow(
      'Action "AgnosticResolver.getAgnostic" has no enabled transports',
    );

    // Resolver WithPath auto-opts into REST; explicit Resolver WithTransports overrides it regardless of order
    class PathedResolver extends Resolver(WithPath('/api/pathed')) {
      getPlain = AgnosticOnly;
      getWithGql = GraphqlViaTrait;
    }

    expect(getResolverAddedTransports(PathedResolver)).toEqual(['rest']);
    const pathedDiscovered = new Map(
      discoverResolverActions(PathedResolver, new PathedResolver(), { transports: [] }).map((action) => [
        action.name,
        action.transports,
      ]),
    );
    expect(pathedDiscovered.get('getPlain')).toEqual(['rest']);
    expect(pathedDiscovered.get('getWithGql')).toEqual(['rest', 'graphql']);

    class ExplicitGraphqlPathedResolver extends Resolver(WithTransports('graphql'), WithPath('/api/ignored')) {
      getPlain = AgnosticOnly;
      getRestAction = RestViaTrait;
    }

    const explicitResolverDiscovered = new Map(
      discoverResolverActions(ExplicitGraphqlPathedResolver, new ExplicitGraphqlPathedResolver(), {
        transports: ['rest', 'graphql'],
      }).map((action) => [action.name, action.transports]),
    );
    expect(explicitResolverDiscovered.get('getPlain')).toEqual(['graphql']);
    // Action-level WithREST still adds 'rest' on top of the Resolver's inherited 'graphql'
    expect(explicitResolverDiscovered.get('getRestAction')).toEqual(['graphql', 'rest']);
  });

  it('enforces Resolver/Action-only target typing at compile time', () => {
    // @ts-expect-error WithTransports is for Resolvers and Actions, not Entities
    const _badEntity = () => Entity(WithTransports('rest'));

    expect(typeof _badEntity).toBe('function');
  });
});

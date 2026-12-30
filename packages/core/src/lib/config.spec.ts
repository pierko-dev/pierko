import 'reflect-metadata';
import { describe, expect, it, vi } from 'vitest';

import { Action, DisabledAction, WithPath, WithRoute, WithStatusCode } from './action/index.ts';
import { mergePierkoDefaults, normalizePierkoDefaults } from './config.ts';
import { Property } from './entity/index.ts';
import { createPierkoApp } from './main.ts';
import { PierkoObject } from './object/index.ts';
import { discoverResolverActions, Resolver } from './resolver/index.ts';
import {
  type PierkoGuard,
  WithCacheControl,
  WithGuards,
  WithResponseHeaders,
  WithTransports,
} from './traits/index.ts';

class ItemDto extends PierkoObject {
  @Property(() => String)
  id!: string;

  @Property(() => String)
  label!: string;
}

describe('Pierko configuration defaults and overrides', () => {
  it('merges top-level defaults with router.defaults cleanly and allows empty opt-in defaults.transports', () => {
    expect(normalizePierkoDefaults({ transports: [] }).transports).toEqual([]);

    const g1: PierkoGuard = () => true;
    const g2: PierkoGuard = () => true;

    const merged = mergePierkoDefaults(
      {
        transports: ['rest'],
        guards: [g1],
        responseHeaders: { 'X-Global': '1', 'X-Shared': 'base' },
        cacheControl: { noStore: true },
        statusCodes: { returning: 201, void: 202 },
        conventions: { mutationMethods: { update: 'PUT', archive: 'POST' }, inferIdPath: false },
      },
      {
        transports: ['graphql'],
        guards: [g2],
        responseHeaders: { 'x-shared': 'override' },
        statusCodes: { void: 200 },
        conventions: { mutationMethods: { archive: 'PATCH' } },
      },
    );

    const normalized = normalizePierkoDefaults(merged);
    expect(normalized.transports).toEqual(['graphql']);
    expect(normalized.guards).toEqual([g1, g2]);
    expect(normalized.responseHeaders).toEqual({
      'x-global': '1',
      'x-shared': 'override',
      'cache-control': 'no-store',
    });
    expect(normalized.statusCodes).toEqual({ returning: 201, void: 200 });
    expect(normalized.conventions.mutationMethods.update).toBe('PUT');
    expect(normalized.conventions.mutationMethods.archive).toBe('PATCH');
    expect(normalized.conventions.inferIdPath).toBe(false);
  });

  it('applies defaults.transports globally and lets Resolver and Action WithTransports override with Action > Resolver > Global precedence', async () => {
    class DefaultedAction extends Action.Returning(() => ItemDto, WithRoute('GET', '/defaulted')) {
      handle() {
        return ItemDto.create({ id: '1', label: 'defaulted' });
      }
    }

    class OptInGraphqlAction extends Action.Returning(
      () => ItemDto,
      WithRoute('GET', '/gql-only'),
      WithTransports('graphql'),
    ) {
      handle() {
        return ItemDto.create({ id: '2', label: 'gql-only' });
      }
    }

    class OptInBothAction extends Action.Returning(
      () => ItemDto,
      WithRoute('GET', '/both'),
      WithTransports('rest', 'graphql'),
    ) {
      handle() {
        return ItemDto.create({ id: '3', label: 'both' });
      }
    }

    class DefaultResolver extends Resolver() {
      getDefaulted = DefaultedAction;
      getOptInGraphql = OptInGraphqlAction;
    }

    class GraphqlFirstResolver extends Resolver(WithTransports('graphql')) {
      getFromResolver = DefaultedAction;
      getDualOverride = OptInBothAction;
    }

    const app = await createPierkoApp({
      defaults: { transports: ['rest'] },
      router: { resolvers: [DefaultResolver, GraphqlFirstResolver] },
    });

    // DefaultResolver.getDefaulted inherits global ['rest'] -> REST works, absent from GraphQL
    expect((await app.request('/default/defaulted')).status).toBe(200);

    // DefaultResolver.getOptInGraphql overrides global ['rest'] -> absent from REST, works on GraphQL
    expect((await app.request('/default/gql-only')).status).toBe(404);

    // GraphqlFirstResolver overrides global ['rest'] with ['graphql'] -> getFromResolver absent on REST
    expect((await app.request('/graphql-first/defaulted')).status).toBe(404);

    // GraphqlFirstResolver.getDualOverride overrides Resolver ['graphql'] with ['rest', 'graphql'] -> works on REST
    expect((await app.request('/graphql-first/both')).status).toBe(200);

    const gqlRes = await app.request('/graphql', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        query: `{
          getOptInGraphql { label }
          getFromResolver { label }
          getDualOverride { label }
          __schema { queryType { fields { name } } }
        }`,
      }),
    });
    const gqlJson = (await gqlRes.json()) as {
      data: {
        getOptInGraphql: { label: string };
        getFromResolver: { label: string };
        getDualOverride: { label: string };
        __schema: { queryType: { fields: Array<{ name: string }> } };
      };
    };

    expect(gqlJson.data.getOptInGraphql.label).toBe('gql-only');
    expect(gqlJson.data.getFromResolver.label).toBe('defaulted');
    expect(gqlJson.data.getDualOverride.label).toBe('both');

    const fieldNames = gqlJson.data.__schema.queryType.fields.map((field) => field.name);
    expect(fieldNames).not.toContain('getDefaulted');
    expect(fieldNames).toEqual(expect.arrayContaining(['getOptInGraphql', 'getFromResolver', 'getDualOverride']));
  });

  it('omits GraphQL endpoint entirely when defaults.transports is REST-only and nothing opts in', async () => {
    class PlainAction extends Action.Returning(() => ItemDto, WithRoute('GET', '/')) {
      handle() {
        return ItemDto.create({ id: '1', label: 'rest-only' });
      }
    }

    class PlainResolver extends Resolver() {
      getPlain = PlainAction;
    }

    const app = await createPierkoApp({
      defaults: { transports: ['rest'] },
      router: { resolvers: [PlainResolver] },
    });

    expect((await app.request('/plain')).status).toBe(200);
    expect((await app.request('/graphql', { method: 'POST' })).status).toBe(404);
  });

  it('supports opt-in defaults.transports: [] by requiring explicit WithTransports(...) on non-disabled actions', async () => {
    class UnboundAction extends Action.Returning(() => ItemDto, WithRoute('GET', '/unbound')) {
      handle() {
        return ItemDto.create({ id: '1', label: 'unbound' });
      }
    }

    class ExplicitRestAction extends Action.Returning(
      () => ItemDto,
      WithRoute('GET', '/explicit'),
      WithTransports('rest'),
    ) {
      handle() {
        return ItemDto.create({ id: '2', label: 'explicit' });
      }
    }

    class WipAction extends Action(DisabledAction) {
      handle() {
        // noop
      }
    }

    class MissingTransportResolver extends Resolver() {
      getUnbound = UnboundAction;
    }

    expect(() =>
      discoverResolverActions(MissingTransportResolver, new MissingTransportResolver(), { transports: [] }),
    ).toThrow('Action "MissingTransportResolver.getUnbound" has no enabled transports');

    class OptInActionResolver extends Resolver() {
      getExplicit = ExplicitRestAction;
      wip = WipAction;
    }

    class OptInResolver extends Resolver(WithTransports('graphql')) {
      getViaResolver = UnboundAction;
    }

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    try {
      const app = await createPierkoApp({
        defaults: { transports: [] },
        router: { resolvers: [OptInActionResolver, OptInResolver] },
      });

      expect(warnSpy).toHaveBeenCalledWith(
        '[pierko] Action "OptInActionResolver.wip" is marked with DisabledAction and is not bound to any transport.',
      );
      expect((await app.request('/opt-in-action/explicit')).status).toBe(200);
      expect((await app.request('/opt-in/unbound')).status).toBe(404);

      const gqlRes = await app.request('/graphql', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ query: '{ getViaResolver { label } }' }),
      });
      expect(await gqlRes.json()).toEqual({ data: { getViaResolver: { label: 'unbound' } } });
    } finally {
      warnSpy.mockRestore();
    }
  });

  it('supports router.rest: false, router.rest.basePath, router.rest.onError, and router.graphql options', async () => {
    class BoomAction extends Action.Returning(() => ItemDto, WithRoute('GET', '/boom')) {
      handle(): ItemDto {
        throw new Error('raw internal boom');
      }
    }

    class HelloAction extends Action.Returning(() => ItemDto, WithRoute('GET', '/hello')) {
      handle() {
        return ItemDto.create({ id: '1', label: 'hi' });
      }
    }

    class RootResolver extends Resolver(WithPath('/')) {
      getHello = HelloAction;
      getBoom = BoomAction;
    }

    class NamedResolver extends Resolver() {
      getItem = HelloAction;
    }

    // 1. REST disabled globally, GraphQL custom endpoint + graphiql: false + maskedErrors: false
    const gqlOnlyApp = await createPierkoApp({
      router: {
        resolvers: [RootResolver],
        rest: false,
        graphql: {
          endpoint: 'api/gql/',
          graphiql: false,
          maskedErrors: false,
        },
      },
    });

    expect((await gqlOnlyApp.request('/hello')).status).toBe(404);

    // GraphiQL GET request disabled
    const graphiqlRes = await gqlOnlyApp.request('/api/gql', {
      method: 'GET',
      headers: { accept: 'text/html' },
    });
    expect(graphiqlRes.status).not.toBe(200);

    // Unmasked GraphQL error exposes raw error message
    const boomGqlRes = await gqlOnlyApp.request('/api/gql', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query: '{ getBoom { id } }' }),
    });
    const boomGql = (await boomGqlRes.json()) as { errors?: Array<{ message: string }> };
    expect(boomGql.errors?.[0]?.message).toBe('raw internal boom');

    // 2. REST basePath + custom onError + graphql: false
    const restApp = await createPierkoApp({
      router: {
        resolvers: [RootResolver, NamedResolver],
        graphql: false,
        rest: {
          basePath: 'api/v1/',
          onError: (error, context) => context.json({ customError: error.message }, 502),
        },
      },
    });

    expect((await restApp.request('/api/v1/hello')).status).toBe(200);
    expect((await restApp.request('/api/v1/named/hello')).status).toBe(200);

    const customErrRes = await restApp.request('/api/v1/boom');
    expect(customErrRes.status).toBe(502);
    expect(await customErrRes.json()).toEqual({ customError: 'raw internal boom' });
  });

  it('merges global -> resolver -> action guards, responseHeaders/cacheControl, and applies custom default statusCodes', async () => {
    const order: Array<string> = [];

    const globalGuard: PierkoGuard = ({ transport }) => {
      order.push(`global:${transport}`);
    };
    const resolverGuard: PierkoGuard = ({ transport }) => {
      order.push(`resolver:${transport}`);
    };
    const actionGuard: PierkoGuard = ({ transport }) => {
      order.push(`action:${transport}`);
    };

    class DefaultReturningAction extends Action.Returning(
      () => ItemDto,
      WithRoute('GET', '/returning'),
      WithGuards(actionGuard),
      WithResponseHeaders({ 'X-Action': 'yes', 'X-Layer': 'action' }),
    ) {
      handle() {
        order.push('handle:returning');
        return ItemDto.create({ id: '1', label: 'ok' });
      }
    }

    class ExplicitStatusAction extends Action.Returning(
      () => ItemDto,
      WithRoute('GET', '/explicit'),
      WithStatusCode(200),
      WithCacheControl({ private: true, maxAge: 10 }),
    ) {
      handle() {
        return ItemDto.create({ id: '2', label: 'explicit' });
      }
    }

    class DefaultVoidAction extends Action(WithRoute('POST', '/void')) {
      handle() {
        // uses defaults.statusCodes.void
      }
    }

    class RuntimeStatusAction extends Action(WithRoute('POST', '/runtime'), WithStatusCode()) {
      handle() {
        this.setStatusCode(204);
      }
    }

    class LayeredResolver extends Resolver(
      WithGuards(resolverGuard),
      WithResponseHeaders({ 'X-Resolver': 'yes', 'X-Layer': 'resolver' }),
      WithCacheControl({ public: true, maxAge: 60 }),
    ) {
      getReturning = DefaultReturningAction;
      getExplicit = ExplicitStatusAction;
      runVoid = DefaultVoidAction;
      runRuntime = RuntimeStatusAction;
    }

    const app = await createPierkoApp({
      defaults: {
        guards: [globalGuard],
        responseHeaders: { 'X-Global': 'yes', 'X-Layer': 'global' },
        cacheControl: { noStore: true },
        statusCodes: { returning: 201, void: 202 },
      },
      router: { resolvers: [LayeredResolver] },
    });

    // Global -> Resolver -> Action guard order + header layering + custom default returning status 201
    const retRes = await app.request('/layered/returning');
    expect(retRes.status).toBe(201);
    expect(retRes.headers.get('x-global')).toBe('yes');
    expect(retRes.headers.get('x-resolver')).toBe('yes');
    expect(retRes.headers.get('x-action')).toBe('yes');
    expect(retRes.headers.get('x-layer')).toBe('action');
    expect(retRes.headers.get('cache-control')).toBe('public, max-age=60');
    expect(order).toEqual(['global:rest', 'resolver:rest', 'action:rest', 'handle:returning']);

    // Explicit WithStatusCode(200) & Action WithCacheControl override defaults and resolver headers
    const expRes = await app.request('/layered/explicit');
    expect(expRes.status).toBe(200);
    expect(expRes.headers.get('cache-control')).toBe('private, max-age=10');
    expect(expRes.headers.get('x-layer')).toBe('resolver');

    // Custom default void status 202 (non-contentless returns JSON/null body with 202)
    const voidRes = await app.request('/layered/void', { method: 'POST' });
    expect(voidRes.status).toBe(202);

    // Runtime setStatusCode(204) overrides default void status 202
    const runtimeRes = await app.request('/layered/runtime', { method: 'POST' });
    expect(runtimeRes.status).toBe(204);

    // Global -> Resolver -> Action guards also run in order on GraphQL
    order.length = 0;
    const gqlRes = await app.request('/graphql', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query: '{ getReturning { id } }' }),
    });
    expect((await gqlRes.json())).toEqual({ data: { getReturning: { id: '1' } } });
    expect(order).toEqual(['global:graphql', 'resolver:graphql', 'action:graphql', 'handle:returning']);
  });

  it('supports overriding discovery conventions (mutationMethods, queryKeywords, queryParamMethods, inferIdPath)', async () => {
    class FetchItemAction extends Action.Returning(() => ItemDto) {
      @Property(() => String)
      id!: string;

      handle() {
        return ItemDto.create({ id: this.id, label: 'fetched' });
      }
    }

    class UpdateItemAction extends Action.Returning(() => ItemDto) {
      @Property(() => String)
      id!: string;

      @Property(() => String)
      label!: string;

      handle() {
        return ItemDto.create({ id: this.id, label: this.label });
      }
    }

    class ArchiveItemAction extends Action.Returning(() => ItemDto) {
      @Property(() => String)
      id!: string;

      handle() {
        return ItemDto.create({ id: this.id, label: 'archived' });
      }
    }

    class DeleteItemAction extends Action.Returning(() => ItemDto) {
      @Property(() => String)
      id!: string;

      @Property(() => String)
      reason!: string;

      handle() {
        return ItemDto.create({ id: this.id, label: this.reason });
      }
    }

    class ConventionResolver extends Resolver() {
      fetchItem = FetchItemAction;
      updateItem = UpdateItemAction;
      archiveItem = ArchiveItemAction;
      deleteItem = DeleteItemAction;
    }

    const app = await createPierkoApp({
      defaults: {
        conventions: {
          mutationMethods: { update: 'PUT', archive: 'POST' },
          queryKeywords: ['get', 'find', 'list', 'fetch'],
          queryParamMethods: ['GET'], // DELETE unbound fields now default to JSON body
          inferIdPath: true,
        },
      },
      router: { resolvers: [ConventionResolver], graphql: false },
    });

    // fetchItem inferred as GET /:id
    const fetchRes = await app.request('/convention/42');
    expect(fetchRes.status).toBe(200);
    expect(await fetchRes.json()).toEqual({ id: '42', label: 'fetched' });

    // updateItem inferred as PUT /:id (overriding default PATCH)
    expect((await app.request('/convention/42', { method: 'PATCH' })).status).toBe(404);
    const putRes = await app.request('/convention/42', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ label: 'replaced' }),
    });
    expect(putRes.status).toBe(200);
    expect(await putRes.json()).toEqual({ id: '42', label: 'replaced' });

    // archiveItem inferred as POST /
    const archiveRes = await app.request('/convention', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id: '42' }),
    });
    expect(archiveRes.status).toBe(200);
    expect(await archiveRes.json()).toEqual({ id: '42', label: 'archived' });

    // deleteItem reads reason from JSON body because DELETE was removed from queryParamMethods
    const delRes = await app.request('/convention/42', {
      method: 'DELETE',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ reason: 'obsolete' }),
    });
    expect(delRes.status).toBe(200);
    expect(await delRes.json()).toEqual({ id: '42', label: 'obsolete' });

    // Disabling inferIdPath and disabling a built-in mutation prefix
    class EditItemAction extends Action() {
      handle() {
        // noop
      }
    }

    class DisabledEditResolver extends Resolver() {
      editItem = EditItemAction;
    }

    expect(() =>
      discoverResolverActions(DisabledEditResolver, new DisabledEditResolver(), {
        conventions: { mutationMethods: { edit: false } },
      }),
    ).toThrow('Could not infer HTTP method for DisabledEditResolver.editItem');

    class NoAutoIdResolver extends Resolver() {
      getItem = FetchItemAction;
    }

    const noAutoIdActions = discoverResolverActions(NoAutoIdResolver, new NoAutoIdResolver(), {
      conventions: { inferIdPath: false },
    });
    expect(noAutoIdActions[0]?.path).toBe('/');
    expect(noAutoIdActions[0]?.restBindings[0]?.source).toBe('query');
  });
});

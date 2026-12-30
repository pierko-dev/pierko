import 'reflect-metadata';
import { beforeEach, describe, expect, it } from 'vitest';

import {
  Action,
  WithConnection,
  WithFullBody,
  WithHeaders,
  WithPath,
  WithQuery,
  WithRoute,
  WithStatusCode,
} from '../action/index.ts';
import { Entity, Property, WithTimestamps } from '../entity/index.ts';
import { HttpError, NotFoundError } from '../errors.ts';
import { PierkoObject } from '../object/index.ts';
import { discoverResolverActions, Resolver } from '../resolver/index.ts';
import { WithTransports } from '../traits/index.ts';

import { createRestRoutes } from './routes.ts';

class RestUser extends Entity(WithTimestamps) {
  @Property(() => String)
  name!: string;
}

class AuditSummary extends PierkoObject {
  @Property(() => Number)
  totalUsers!: number;
}

class BatchPayload extends PierkoObject {
  @Property(() => String)
  label!: string;
}

class BatchResult extends PierkoObject {
  @Property(() => String)
  label!: string;

  @Property(() => [String])
  tags!: Array<string>;
}

const users = new Map<string, RestUser>();
let nextId = 1;

const makeUser = (id: string, name: string): RestUser =>
  Object.assign(new RestUser(), {
    id,
    name,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  });

const attachErrorFormatter = (app: ReturnType<typeof createRestRoutes>) => {
  if (!app) {
    throw new Error('Expected REST routes to be defined');
  }

  app.onError((error, context) => {
    if (error instanceof HttpError) {
      const { code, details, message, statusCode } = error;

      return context.json({ code: code || undefined, details, error: message }, statusCode);
    }

    return context.json({ error: 'Internal Server Error' }, 500);
  });

  return app;
};

describe('createRestRoutes', () => {
  beforeEach(() => {
    users.clear();
    nextId = 1;
  });

  it('returns undefined when no actions have the rest transport enabled', () => {
    class GraphqlOnlyAction extends Action(WithRoute('GET', '/only-gql'), WithTransports('graphql')) {
      handle() {
        // noop
      }
    }

    class GraphqlOnlyResolver extends Resolver() {
      getOnly = GraphqlOnlyAction;
    }

    const actions = discoverResolverActions(GraphqlOnlyResolver, new GraphqlOnlyResolver());
    expect(createRestRoutes(actions)).toBeUndefined();
  });

  it('serves REST endpoints with convention inference, flat-input bindings, status codes, and JSON body validation', async () => {
    class ListUsersAction extends Action.Returning(() => [RestUser]) {
      @Property(() => String, { nullable: true })
      search?: string | null;

      async handle() {
        const all = [...users.values()];
        if (!this.search) {
          return all;
        }
        const term = this.search.toLowerCase();
        return all.filter((user) => user.name.toLowerCase().includes(term));
      }
    }

    class GetAuditAction extends Action.Returning(() => AuditSummary, WithRoute('GET', '/audit')) {
      handle() {
        return AuditSummary.create({ totalUsers: users.size });
      }
    }

    class GetUserAction extends Action.Returning(() => RestUser) {
      @Property(() => String)
      id!: string;

      async handle() {
        const user = users.get(this.id);
        if (!user) {
          throw new NotFoundError(`User "${this.id}" not found`);
        }
        return user;
      }
    }

    class CreateUserAction extends Action.Returning(
      () => RestUser,
      WithStatusCode(201),
      WithHeaders('idempotencyKey'),
      WithQuery('dryRun'),
    ) {
      @Property(() => String)
      name!: string;

      @Property(() => String, { nullable: true })
      idempotencyKey?: string | null;

      @Property(() => Boolean, { defaultValue: false })
      dryRun!: boolean;

      async handle() {
        const id = this.idempotencyKey ? `idem-${this.idempotencyKey}` : String(nextId++);
        const user = makeUser(id, this.name);
        if (!this.dryRun) {
          users.set(id, user);
        }
        return user;
      }
    }

    class UpdateUserAction extends Action.Returning(() => RestUser, WithPath('/:id'), WithStatusCode()) {
      @Property(() => String)
      id!: string;

      @Property(() => String)
      name!: string;

      async handle() {
        const existing = users.get(this.id);
        if (!existing) {
          const created = makeUser(this.id, this.name);
          users.set(this.id, created);
          this.setStatusCode(201);
          return created;
        }
        existing.name = this.name;
        return existing;
      }
    }

    class DeleteUserAction extends Action() {
      @Property(() => String)
      id!: string;

      async handle() {
        if (!users.delete(this.id)) {
          throw new NotFoundError(`User "${this.id}" not found`);
        }
      }
    }

    class RestUserResolver extends Resolver.For(RestUser) {
      listUsers = ListUsersAction;
      getAudit = GetAuditAction;
      getUser = GetUserAction;
      createUser = CreateUserAction;
      updateUser = UpdateUserAction;
      deleteUser = DeleteUserAction;
    }

    const actions = discoverResolverActions(RestUserResolver, new RestUserResolver());
    const routes = createRestRoutes(actions);
    expect(routes).toBeDefined();
    const app = attachErrorFormatter(routes);

    const dryRunRes = await app.request('/?dryRun=true', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'idempotency-key': 'dry' },
      body: JSON.stringify({ name: 'Ghost' }),
    });
    expect(dryRunRes.status).toBe(201);
    expect(await dryRunRes.json()).toMatchObject({ id: 'idem-dry', name: 'Ghost' });
    expect(users.size).toBe(0);

    const createRes = await app.request('/', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'idempotency-key': 'u1' },
      body: JSON.stringify({ name: 'Ada' }),
    });
    expect(createRes.status).toBe(201);
    expect(await createRes.json()).toMatchObject({ id: 'idem-u1', name: 'Ada' });

    const invalidRes = await app.request('/', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
    expect(invalidRes.status).toBe(400);
    expect(await invalidRes.json()).toMatchObject({
      code: 'VALIDATION_ERROR',
      details: [{ field: 'name', message: 'Missing required field "name".' }],
    });

    const badJsonRes = await app.request('/', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{invalid',
    });
    expect(badJsonRes.status).toBe(400);
    expect(await badJsonRes.json()).toMatchObject({ code: 'INVALID_JSON' });

    const listRes = await app.request('/?search=ada');
    expect(listRes.status).toBe(200);
    expect(await listRes.json()).toHaveLength(1);

    const auditRes = await app.request('/audit');
    expect(auditRes.status).toBe(200);
    expect(await auditRes.json()).toEqual({ totalUsers: 1 });

    const getRes = await app.request('/idem-u1');
    expect(getRes.status).toBe(200);
    expect(await getRes.json()).toMatchObject({ id: 'idem-u1', name: 'Ada' });

    const missingRes = await app.request('/nope');
    expect(missingRes.status).toBe(404);
    expect(await missingRes.json()).toMatchObject({ code: 'NOT_FOUND', error: 'User "nope" not found' });

    const patchRes = await app.request('/idem-u1', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Ada Lovelace' }),
    });
    expect(patchRes.status).toBe(200);
    expect(await patchRes.json()).toMatchObject({ id: 'idem-u1', name: 'Ada Lovelace' });

    const upsertRes = await app.request('/custom-2', {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'Grace' }),
    });
    expect(upsertRes.status).toBe(201);
    expect(await upsertRes.json()).toMatchObject({ id: 'custom-2', name: 'Grace' });

    const deleteRes = await app.request('/idem-u1', { method: 'DELETE' });
    expect(deleteRes.status).toBe(204);
    expect(await deleteRes.text()).toBe('');
  });

  it('handles array query params, WithFullBody, and empty JSON bodies', async () => {
    class FilterTagsAction extends Action.Returning(() => BatchResult, WithRoute('GET', '/tags')) {
      @Property(() => [String], { nullable: true })
      tags?: Array<string> | null;

      handle() {
        return BatchResult.create({ label: 'filtered', tags: this.tags ?? [] });
      }
    }

    class SubmitFullBodyAction extends Action.Returning(
      () => BatchResult,
      WithRoute('POST', '/batch'),
      WithFullBody('payload'),
      WithQuery('tags'),
    ) {
      @Property(() => BatchPayload)
      payload!: BatchPayload;

      @Property(() => [String], { nullable: true })
      tags?: Array<string> | null;

      handle() {
        return BatchResult.create({ label: this.payload.label, tags: this.tags ?? [] });
      }
    }

    class EdgeResolver extends Resolver() {
      filterTags = FilterTagsAction;
      submitBatch = SubmitFullBodyAction;
    }

    const actions = discoverResolverActions(EdgeResolver, new EdgeResolver());
    const app = attachErrorFormatter(createRestRoutes(actions));

    const tagsRes = await app.request('/tags?tags=alpha&tags=beta');
    expect(tagsRes.status).toBe(200);
    expect(await tagsRes.json()).toEqual({ label: 'filtered', tags: ['alpha', 'beta'] });

    const emptyTagsRes = await app.request('/tags');
    expect(emptyTagsRes.status).toBe(200);
    expect(await emptyTagsRes.json()).toEqual({ label: 'filtered', tags: [] });

    const fullBodyRes = await app.request('/batch?tags=x', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ label: 'bulk-1' }),
    });
    expect(fullBodyRes.status).toBe(200);
    expect(await fullBodyRes.json()).toEqual({ label: 'bulk-1', tags: ['x'] });

    const emptyBodyRes = await app.request('/batch', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '   ',
    });
    expect(emptyBodyRes.status).toBe(400);
    expect(await emptyBodyRes.json()).toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('resolves lazy Connection totalCount thunks and omits disabled totalCount in REST JSON responses', async () => {
    class RestFeedItem extends Entity() {
      @Property(() => String)
      title!: string;
    }

    const items = [Object.assign(new RestFeedItem(), { id: 'f-1', title: 'Update' })];

    class ListLazyRestAction extends Action.Returning(
      () => RestFeedItem,
      WithConnection({ name: 'LazyRestFeed' }),
      WithRoute('GET', '/lazy'),
    ) {
      async handle() {
        return this.connectionFromTuple([items, async () => 55]);
      }
    }

    class ListOmittedRestAction extends Action.Returning(
      () => RestFeedItem,
      WithConnection({ name: 'OmittedRestFeed', totalCount: false }),
      WithRoute('GET', '/stream'),
    ) {
      async handle() {
        return this.connectionFromArray(items);
      }
    }

    class ListObjectConnAction extends Action.Returning(
      () => AuditSummary,
      WithConnection(),
      WithRoute('GET', '/summaries'),
    ) {
      handle() {
        const all = [AuditSummary.create({ totalUsers: 1 }), AuditSummary.create({ totalUsers: 2 })];
        return this.connectionFromTuple([all, all.length]);
      }
    }

    class RestFeedResolver extends Resolver.For(RestFeedItem) {
      listLazy = ListLazyRestAction;
      listStream = ListOmittedRestAction;
      listSummaries = ListObjectConnAction;
    }

    const actions = discoverResolverActions(RestFeedResolver, new RestFeedResolver());
    const app = attachErrorFormatter(createRestRoutes(actions));

    const lazyRes = await app.request('/lazy');
    expect(lazyRes.status).toBe(200);
    expect(await lazyRes.json()).toMatchObject({
      totalCount: 55,
      edges: [{ node: { id: 'f-1', title: 'Update' } }],
    });

    const streamRes = await app.request('/stream');
    expect(streamRes.status).toBe(200);
    const streamBody = (await streamRes.json()) as Record<string, unknown>;
    expect('totalCount' in streamBody).toBe(false);
    expect(streamBody.edges).toHaveLength(1);

    const summariesRes = await app.request('/summaries?first=1');
    expect(summariesRes.status).toBe(200);
    expect(await summariesRes.json()).toMatchObject({
      totalCount: 2,
      pageInfo: { hasNextPage: true, hasPreviousPage: false },
      edges: [{ node: { totalUsers: 1 } }],
    });
  });
});

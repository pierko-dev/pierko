import 'reflect-metadata';
import { beforeEach, describe, expect, it } from 'vitest';

import { Action, WithHeaders, WithQuery, WithRoute, WithStatusCode } from '../action/index.ts';
import { Entity, Property, WithTimestamps } from '../entity/index.ts';
import { NotFoundError } from '../errors.ts';
import { PierkoObject } from '../object/index.ts';
import { Connection, ConnectionArgs, connectionFromArray, connectionFromTuple, Edge } from '../relay/index.ts';
import { discoverResolverActions, Resolver } from '../resolver/index.ts';
import { WithTransports } from '../traits/index.ts';

import { createGraphqlHandler } from './graphql.ts';

class GqlUser extends Entity(WithTimestamps) {
  @Property(() => String)
  name!: string;
}

class GqlAuditSummary extends PierkoObject {
  @Property(() => Number)
  totalUsers!: number;
}

const users = new Map<string, GqlUser>();

const makeUser = (id: string, name: string): GqlUser =>
  Object.assign(new GqlUser(), {
    id,
    name,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  });

const requireGraphqlHandler = async (...args: Parameters<typeof createGraphqlHandler>) => {
  const yoga = await createGraphqlHandler(...args);

  if (!yoga) {
    throw new Error('Expected GraphQL handler to be defined');
  }

  return yoga;
};

describe('createGraphqlHandler', () => {
  beforeEach(() => {
    users.clear();
  });

  it('returns undefined when no actions have the graphql transport enabled', async () => {
    class RestOnlyAction extends Action(WithRoute('GET', '/rest-only'), WithTransports('rest')) {
      handle() {
        // noop
      }
    }

    class RestOnlyResolver extends Resolver() {
      getRestOnly = RestOnlyAction;
    }

    const actions = discoverResolverActions(RestOnlyResolver, new RestOnlyResolver());
    const handler = await createGraphqlHandler([{ ResolverClass: RestOnlyResolver, actions }], {
      endpoint: '/graphql',
    });

    expect(handler).toBeUndefined();
  });

  it('executes queries, mutations, inherited entity fields, PierkoObject types, void mutations, and structured HttpErrors', async () => {
    class ListUsersAction extends Action.Returning(() => [GqlUser]) {
      handle() {
        return [...users.values()];
      }
    }

    class GetAuditAction extends Action.Returning(() => GqlAuditSummary, WithRoute('GET', '/audit')) {
      handle() {
        return GqlAuditSummary.create({ totalUsers: users.size });
      }
    }

    class GetUserAction extends Action.Returning(() => GqlUser) {
      @Property(() => String)
      id!: string;

      handle() {
        const user = users.get(this.id);
        if (!user) {
          throw new NotFoundError(`User "${this.id}" not found`);
        }
        return user;
      }
    }

    class CreateUserAction extends Action.Returning(
      () => GqlUser,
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

      handle() {
        const id = this.idempotencyKey ? `idem-${this.idempotencyKey}` : 'auto-1';
        const user = makeUser(id, this.name);
        if (!this.dryRun) {
          users.set(id, user);
        }
        return user;
      }
    }

    class DeleteUserAction extends Action() {
      @Property(() => String)
      id!: string;

      handle() {
        if (!users.delete(this.id)) {
          throw new NotFoundError(`User "${this.id}" not found`);
        }
      }
    }

    class GqlUserResolver extends Resolver.For(GqlUser) {
      listUsers = ListUsersAction;
      getAudit = GetAuditAction;
      getUser = GetUserAction;
      createUser = CreateUserAction;
      deleteUser = DeleteUserAction;
    }

    const actions = discoverResolverActions(GqlUserResolver, new GqlUserResolver());
    const yoga = await requireGraphqlHandler([{ ResolverClass: GqlUserResolver, actions }], { endpoint: '/graphql' });

    const gql = async (query: string) => {
      const response = await yoga.fetch(
        new Request('http://localhost/graphql', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ query }),
        }),
      );
      expect(response.status).toBe(200);
      return (await response.json()) as {
        data?: Record<string, unknown>;
        errors?: Array<{ message: string; extensions?: Record<string, unknown> }>;
      };
    };

    const created = await gql(`
      mutation {
        createUser(name: "Pat", idempotencyKey: "gql1") {
          id
          name
          createdAt
        }
      }
    `);
    expect(created.errors).toBeUndefined();
    expect(created.data).toEqual({
      createUser: { id: 'idem-gql1', name: 'Pat', createdAt: '2026-01-01T00:00:00.000Z' },
    });

    const queried = await gql(`
      query {
        listUsers { id name }
        getUser(id: "idem-gql1") { id name }
        getAudit { totalUsers }
        __type(name: "GqlUser") { interfaces { name } }
      }
    `);
    expect(queried.errors).toBeUndefined();
    expect(queried.data).toEqual({
      listUsers: [{ id: 'idem-gql1', name: 'Pat' }],
      getUser: { id: 'idem-gql1', name: 'Pat' },
      getAudit: { totalUsers: 1 },
      __type: { interfaces: [{ name: 'Node' }] },
    });

    const missing = await gql(`query { getUser(id: "nope") { id } }`);
    expect(missing.errors?.[0]).toMatchObject({
      message: 'User "nope" not found',
      extensions: { code: 'NOT_FOUND', statusCode: 404 },
    });

    const deleted = await gql(`mutation { deleteUser(id: "idem-gql1") }`);
    expect(deleted.errors).toBeUndefined();
    expect(deleted.data).toEqual({ deleteUser: true });
    expect(users.size).toBe(0);
  });

  it('supports custom GraphQL endpoints and fallback _pierkoHealth query for mutation-only apps', async () => {
    class TriggerJobAction extends Action(WithRoute('POST', '/trigger')) {
      handle() {
        // noop
      }
    }

    class JobResolver extends Resolver() {
      triggerJob = TriggerJobAction;
    }

    const actions = discoverResolverActions(JobResolver, new JobResolver());
    const yoga = await requireGraphqlHandler([{ ResolverClass: JobResolver, actions }], { endpoint: '/api/gql' });

    const healthRes = await yoga.fetch(
      new Request('http://localhost/api/gql', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ query: '{ _pierkoHealth }' }),
      }),
    );
    expect(healthRes.status).toBe(200);
    expect(await healthRes.json()).toEqual({ data: { _pierkoHealth: true } });

    const mutationRes = await yoga.fetch(
      new Request('http://localhost/api/gql', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ query: 'mutation { triggerJob }' }),
      }),
    );
    expect(mutationRes.status).toBe(200);
    expect(await mutationRes.json()).toEqual({ data: { triggerJob: true } });
  });

  it('recursively registers Connection, Edge, and Entity types when returning a Relay Connection', async () => {
    class RelayWidget extends Entity() {
      @Property(() => String)
      title!: string;
    }

    const RelayWidgetEdge = Edge(RelayWidget);
    const RelayWidgetConnection = Connection(RelayWidgetEdge);

    const widgets = [
      Object.assign(new RelayWidget(), { id: 'w-1', title: 'Alpha' }),
      Object.assign(new RelayWidget(), { id: 'w-2', title: 'Beta' }),
    ];

    class ListWidgetsAction extends Action.Returning(() => RelayWidgetConnection) {
      async handle() {
        const result = connectionFromTuple([widgets, widgets.length], new ConnectionArgs());
        return RelayWidgetConnection.create(result);
      }
    }

    class RelayWidgetResolver extends Resolver.For(RelayWidget) {
      listWidgets = ListWidgetsAction;
    }

    const actions = discoverResolverActions(RelayWidgetResolver, new RelayWidgetResolver());
    const yoga = await requireGraphqlHandler([{ ResolverClass: RelayWidgetResolver, actions }], {
      endpoint: '/graphql',
    });

    const response = await yoga.fetch(
      new Request('http://localhost/graphql', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          query: `{
            listWidgets {
              totalCount
              pageInfo { hasNextPage hasPreviousPage }
              edges { cursor node { id title } }
            }
          }`,
        }),
      }),
    );

    expect(response.status).toBe(200);
    const json = (await response.json()) as {
      data?: {
        listWidgets: {
          totalCount: number;
          pageInfo: { hasNextPage: boolean; hasPreviousPage: boolean };
          edges: Array<{ cursor: string; node: { id: string; title: string } }>;
        };
      };
      errors?: unknown;
    };

    expect(json.errors).toBeUndefined();
    expect(json.data?.listWidgets.totalCount).toBe(2);
    expect(json.data?.listWidgets.pageInfo).toEqual({ hasNextPage: false, hasPreviousPage: false });
    expect(json.data?.listWidgets.edges.map((edge) => edge.node)).toEqual([
      { id: 'w-1', title: 'Alpha' },
      { id: 'w-2', title: 'Beta' },
    ]);
  });

  it('supports omitted, nullable, and lazy totalCount on GraphQL Relay Connections without running COUNT when unselected', async () => {
    class FeedPost extends Entity() {
      @Property(() => String)
      title!: string;
    }

    const FeedPostEdge = Edge(FeedPost);
    const LazyFeedConnection = Connection(FeedPostEdge, { name: 'LazyFeedPost' });
    const NullableFeedConnection = Connection(FeedPostEdge, { name: 'NullableFeedPost', totalCount: 'nullable' });
    const OmittedFeedConnection = Connection(FeedPostEdge, { name: 'StreamFeedPost', totalCount: false });

    const posts = [Object.assign(new FeedPost(), { id: 'p-1', title: 'Hello' })];
    let countExecutions = 0;

    class ListLazyFeedAction extends Action.Returning(() => LazyFeedConnection) {
      async handle() {
        const slice = connectionFromTuple(
          [
            posts,
            async () => {
              countExecutions += 1;
              return 77;
            },
          ],
          new ConnectionArgs(),
        );
        return LazyFeedConnection.create(slice);
      }
    }

    class ListNullableFeedAction extends Action.Returning(() => NullableFeedConnection) {
      async handle() {
        const slice = connectionFromArray(posts, new ConnectionArgs());
        return NullableFeedConnection.create(slice);
      }
    }

    class ListStreamFeedAction extends Action.Returning(() => OmittedFeedConnection) {
      async handle() {
        const slice = connectionFromArray(posts, new ConnectionArgs());
        return OmittedFeedConnection.create(slice);
      }
    }

    class FeedPostResolver extends Resolver.For(FeedPost) {
      listLazy = ListLazyFeedAction;
      listNullable = ListNullableFeedAction;
      listStream = ListStreamFeedAction;
    }

    const actions = discoverResolverActions(FeedPostResolver, new FeedPostResolver());
    const yoga = await requireGraphqlHandler([{ ResolverClass: FeedPostResolver, actions }], {
      endpoint: '/graphql',
    });

    const queryGql = async (query: string) => {
      const response = await yoga.fetch(
        new Request('http://localhost/graphql', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ query }),
        }),
      );
      return (await response.json()) as {
        data?: Record<string, unknown>;
        errors?: Array<{ message: string }>;
      };
    };

    // 1. Lazy totalCount NOT selected -> thunk is never invoked
    const withoutTotal = await queryGql('{ listLazy { edges { node { id title } } } }');
    expect(withoutTotal.errors).toBeUndefined();
    expect(countExecutions).toBe(0);

    // 2. Lazy totalCount selected -> thunk is invoked
    const withTotal = await queryGql('{ listLazy { totalCount edges { node { id } } } }');
    expect(withTotal.errors).toBeUndefined();
    expect(withTotal.data).toMatchObject({ listLazy: { totalCount: 77 } });
    expect(countExecutions).toBe(1);

    // 3. Nullable totalCount omitted -> resolves as null
    const nullableRes = await queryGql('{ listNullable { totalCount edges { node { id } } } }');
    expect(nullableRes.errors).toBeUndefined();
    expect(nullableRes.data).toMatchObject({ listNullable: { totalCount: null } });

    // 4. Omitted totalCount -> field does not exist on GraphQL schema type
    const omittedRes = await queryGql('{ listStream { totalCount } }');
    expect(omittedRes.errors?.[0]?.message).toContain('Cannot query field "totalCount" on type "StreamFeedPostConnection"');
  });
});

import 'reflect-metadata';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { beforeEach, describe, expect, it } from 'vitest';

import {
  Action,
  WithConnection,
  WithFields,
  WithGraphQLInput,
  WithHeaders,
  WithQuery,
  WithRoute,
  WithStatusCode,
} from '../action/index.ts';
import { Entity, Property, WithTimestamps } from '../entity/index.ts';
import { NotFoundError } from '../errors.ts';
import { PierkoInput } from '../input/index.ts';
import { PierkoObject } from '../object/index.ts';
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
        createUser(input: { name: "Pat", idempotencyKey: "gql1" }) {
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

    const widgets = [
      Object.assign(new RelayWidget(), { id: 'w-1', title: 'Alpha' }),
      Object.assign(new RelayWidget(), { id: 'w-2', title: 'Beta' }),
    ];

    class ListWidgetsAction extends Action.Returning(() => RelayWidget, WithConnection()) {
      async handle() {
        return this.connectionFromTuple([widgets, widgets.length]);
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

    const posts = [Object.assign(new FeedPost(), { id: 'p-1', title: 'Hello' })];
    let countExecutions = 0;

    class ListLazyFeedAction extends Action.Returning(() => FeedPost, WithConnection({ name: 'LazyFeedPost' })) {
      async handle() {
        return this.connectionFromTuple([
          posts,
          async () => {
            countExecutions += 1;
            return 77;
          },
        ]);
      }
    }

    class ListNullableFeedAction extends Action.Returning(
      () => FeedPost,
      WithConnection({ name: 'NullableFeedPost', totalCount: 'nullable' }),
    ) {
      async handle() {
        return this.connectionFromArray(posts);
      }
    }

    class ListStreamFeedAction extends Action.Returning(
      () => FeedPost,
      WithConnection({ name: 'StreamFeedPost', totalCount: false }),
    ) {
      async handle() {
        return this.connectionFromArray(posts);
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

  it('emits a GraphQL SDL schema file when emitSchemaFile is configured', async () => {
    class EmitSchemaAction extends Action.Returning(() => GqlAuditSummary) {
      handle() {
        return GqlAuditSummary.create({ totalUsers: 1 });
      }
    }

    class EmitSchemaResolver extends Resolver() {
      getAuditSummary = EmitSchemaAction;
    }

    const tempDir = await mkdtemp(join(tmpdir(), 'pierko-gql-schema-'));

    try {
      const schemaPath = join(tempDir, 'schema.graphql');
      const actions = discoverResolverActions(EmitSchemaResolver, new EmitSchemaResolver());

      await requireGraphqlHandler([{ ResolverClass: EmitSchemaResolver, actions }], {
        endpoint: '/graphql',
        emitSchemaFile: schemaPath,
      });

      const sdl = await readFile(schemaPath, 'utf8');

      expect(sdl).toContain('type Query');
      expect(sdl).toContain('getAuditSummary: GqlAuditSummary!');
      expect(sdl).toContain('type GqlAuditSummary');
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  });

  it('wraps mutations in generated InputTypes, keeps ID-only mutations flat, supports PierkoInput verbatim names, WithFields, liftPathArgs, and WithConnection', async () => {
    class DistrictMeta extends PierkoObject {
      @Property(() => String)
      region!: string;
    }

    class District extends Entity(WithTimestamps) {
      @Property(() => String)
      name!: string;

      @Property(() => DistrictMeta, { nullable: true })
      meta?: DistrictMeta | null;
    }

    class DistrictsFilter extends PierkoInput {
      @Property(() => String, { nullable: true })
      query?: string | null;
    }

    class DistrictsSort extends PierkoInput {
      @Property(() => String, { nullable: true })
      field?: string | null;
    }

    const districts = new Map<string, District>([
      ['d-1', Object.assign(new District(), { id: 'd-1', name: 'Old Town', meta: DistrictMeta.create({ region: 'Central' }) })],
      ['d-2', Object.assign(new District(), { id: 'd-2', name: 'New Town', meta: DistrictMeta.create({ region: 'East' }) })],
    ]);

    class ListDistrictsAction extends Action.Returning(() => District, WithConnection()) {
      @Property(() => DistrictsFilter, { nullable: true })
      filter?: DistrictsFilter | null;

      @Property(() => DistrictsSort, { nullable: true })
      sort?: DistrictsSort | null;

      handle() {
        const all = [...districts.values()].filter((d) =>
          this.filter?.query ? d.name.toLowerCase().includes(this.filter.query.toLowerCase()) : true,
        );
        return this.connectionFromTuple([all, all.length]);
      }
    }

    class ListGroupedDistrictsAction extends Action.Returning(
      () => District,
      WithRoute('GET', '/grouped'),
      WithConnection({ pagination: { input: true } }),
    ) {
      handle() {
        const all = [...districts.values()];
        return this.connectionFromTuple([all, all.length]);
      }
    }

    class ListMetaConnectionAction extends Action.Returning(
      () => DistrictMeta,
      WithRoute('GET', '/metas'),
      WithConnection({ pagination: false }),
    ) {
      handle() {
        const all = [DistrictMeta.create({ region: 'North' })];
        return this.connectionFromTuple([all, all.length]);
      }
    }

    class CreateDistrictAction extends Action.Returning(() => District, WithFields(District)) {
      handle() {
        const created = Object.assign(new District(), {
          id: 'd-3',
          name: this.name,
          meta: this.meta ? DistrictMeta.create(this.meta) : null,
        });
        districts.set(created.id, created);
        return created;
      }
    }

    class UpdateDistrictAction extends Action.Returning(() => District, WithFields(District, { partial: true })) {
      handle() {
        const existing = districts.get(this.id);
        if (!existing) {
          throw new NotFoundError(`District "${this.id}" not found`);
        }
        if (this.name !== undefined && this.name !== null) {
          existing.name = this.name;
        }
        return existing;
      }
    }

    class UpdateDistrictSeparateAction extends Action.Returning(
      () => District,
      WithRoute('PATCH', '/:id/separate'),
      WithFields(District, { partial: true }),
      WithGraphQLInput({ separate: ['id'] }),
    ) {
      handle() {
        const existing = districts.get(this.id);
        if (!existing) {
          throw new NotFoundError(`District "${this.id}" not found`);
        }
        if (this.name !== undefined && this.name !== null) {
          existing.name = this.name;
        }
        return existing;
      }
    }

    class DeleteDistrictAction extends Action() {
      @Property(() => String)
      id!: string;

      handle() {
        districts.delete(this.id);
      }
    }

    class FlatMutationAction extends Action.Returning(
      () => DistrictMeta,
      WithRoute('POST', '/flat'),
      WithGraphQLInput(false),
    ) {
      @Property(() => String)
      region!: string;

      handle() {
        return DistrictMeta.create({ region: this.region });
      }
    }

    class DistrictResolver extends Resolver.For(District) {
      districts = ListDistrictsAction;
      groupedDistricts = ListGroupedDistrictsAction;
      listMetas = ListMetaConnectionAction;
      createDistrict = CreateDistrictAction;
      updateDistrict = UpdateDistrictAction;
      updateDistrictSeparate = UpdateDistrictSeparateAction;
      deleteDistrict = DeleteDistrictAction;
      flatMeta = FlatMutationAction;
    }

    const tempDir = await mkdtemp(join(tmpdir(), 'pierko-gql-dx-'));

    try {
      const schemaPath = join(tempDir, 'schema.graphql');
      const actions = discoverResolverActions(DistrictResolver, new DistrictResolver());
      const yoga = await requireGraphqlHandler([{ ResolverClass: DistrictResolver, actions }], {
        endpoint: '/graphql',
        emitSchemaFile: schemaPath,
      });

      const sdl = await readFile(schemaPath, 'utf8');

      // PierkoInput registers verbatim (no forced Input suffix), PierkoObject registers as DistrictMetaInput
      expect(sdl).toContain('input DistrictsFilter');
      expect(sdl).toContain('input DistrictsSort');
      expect(sdl).not.toContain('DistrictsFilterInput');
      expect(sdl).toContain('input DistrictMetaInput');

      // Queries: flat Relay args (Int!) + nested PierkoInput; grouped pagination uses ConnectionArgsInput; pagination: false omits args
      expect(sdl).toMatch(
        /districts\(\s*"""Paginate after opaque cursor"""\s*after: String\s*"""Paginate before opaque cursor"""\s*before: String\s*filter: DistrictsFilter\s*"""Paginate first"""\s*first: Int\s*"""Paginate last"""\s*last: Int\s*sort: DistrictsSort\s*\): DistrictConnection!/,
      );
      expect(sdl).toContain('groupedDistricts(pagination: ConnectionArgsInput): DistrictConnection!');
      expect(sdl).toContain('listMetas: DistrictMetaConnection!');
      expect(sdl).toContain('input ConnectionArgsInput');

      // Mutations: CreateDistrictInput, UpdateDistrictInput (id inside), UpdateDistrictSeparateInput (id separate), ID-only flat delete, explicit flat opt-out
      expect(sdl).toContain('createDistrict(input: CreateDistrictInput!): District!');
      expect(sdl).toContain('updateDistrict(input: UpdateDistrictInput!): District!');
      expect(sdl).toContain('updateDistrictSeparate(id: ID!, input: UpdateDistrictSeparateInput!): District!');
      expect(sdl).toContain('deleteDistrict(id: String!): Boolean!');
      expect(sdl).not.toContain('DeleteDistrictInput');
      expect(sdl).toContain('flatMeta(region: String!): DistrictMeta!');

      const exec = async (query: string) => {
        const res = await yoga.fetch(
          new Request('http://localhost/graphql', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ query }),
          }),
        );
        return (await res.json()) as { data?: Record<string, unknown>; errors?: unknown };
      };

      const listRes = await exec(`
        query {
          districts(first: 1, filter: { query: "town" }) {
            totalCount
            pageInfo { hasNextPage }
            edges { node { id name meta { region } } }
          }
          groupedDistricts(pagination: { first: 1 }) {
            totalCount
            edges { node { id name } }
          }
          listMetas {
            totalCount
            edges { node { region } }
          }
        }
      `);
      expect(listRes.errors).toBeUndefined();
      expect(listRes.data).toMatchObject({
        districts: {
          totalCount: 2,
          pageInfo: { hasNextPage: true },
          edges: [{ node: { id: 'd-1', name: 'Old Town', meta: { region: 'Central' } } }],
        },
        groupedDistricts: {
          totalCount: 2,
          edges: [{ node: { id: 'd-1', name: 'Old Town' } }],
        },
        listMetas: {
          totalCount: 1,
          edges: [{ node: { region: 'North' } }],
        },
      });

      const mutRes = await exec(`
        mutation {
          createDistrict(input: { name: "Harbor", meta: { region: "South" } }) { id name meta { region } }
          updateDistrict(input: { id: "d-1", name: "Historic Old Town" }) { id name }
          updateDistrictSeparate(id: "d-2", input: { name: "Modern Town" }) { id name }
          deleteDistrict(id: "d-3")
          flatMeta(region: "West") { region }
        }
      `);
      expect(mutRes.errors).toBeUndefined();
      expect(mutRes.data).toEqual({
        createDistrict: { id: 'd-3', name: 'Harbor', meta: { region: 'South' } },
        updateDistrict: { id: 'd-1', name: 'Historic Old Town' },
        updateDistrictSeparate: { id: 'd-2', name: 'Modern Town' },
        deleteDistrict: true,
        flatMeta: { region: 'West' },
      });

      // Verify liftPathArgs: true globally lifts path-bound `id` on updateDistrict
      const liftedSchemaPath = join(tempDir, 'schema-lifted.graphql');
      await requireGraphqlHandler([{ ResolverClass: DistrictResolver, actions }], {
        endpoint: '/graphql',
        emitSchemaFile: liftedSchemaPath,
        liftPathArgs: true,
      });
      const liftedSdl = await readFile(liftedSchemaPath, 'utf8');
      expect(liftedSdl).toContain('updateDistrict(id: ID!, input: UpdateDistrictInput!): District!');
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  });

  it('supports inputStyle: "flat" and inputStyle: "input" global modes', async () => {
    class ModeItem extends PierkoObject {
      @Property(() => String)
      label!: string;
    }

    class SearchModeAction extends Action.Returning(() => [ModeItem], WithRoute('GET', '/search')) {
      @Property(() => String, { nullable: true })
      q?: string | null;

      handle() {
        return [ModeItem.create({ label: this.q ?? 'all' })];
      }
    }

    class CreateModeAction extends Action.Returning(() => ModeItem, WithRoute('POST', '/')) {
      @Property(() => String)
      label!: string;

      handle() {
        return ModeItem.create({ label: this.label });
      }
    }

    class ModeResolver extends Resolver() {
      searchModes = SearchModeAction;
      createMode = CreateModeAction;
    }

    const actions = discoverResolverActions(ModeResolver, new ModeResolver());
    const tempDir = await mkdtemp(join(tmpdir(), 'pierko-gql-modes-'));

    try {
      const flatPath = join(tempDir, 'flat.graphql');
      await requireGraphqlHandler([{ ResolverClass: ModeResolver, actions }], {
        endpoint: '/graphql',
        inputStyle: 'flat',
        emitSchemaFile: flatPath,
      });
      const flatSdl = await readFile(flatPath, 'utf8');
      expect(flatSdl).toContain('createMode(label: String!): ModeItem!');
      expect(flatSdl).toContain('searchModes(q: String): [ModeItem!]!');

      const allInputPath = join(tempDir, 'all-input.graphql');
      const allInputYoga = await requireGraphqlHandler([{ ResolverClass: ModeResolver, actions }], {
        endpoint: '/graphql',
        inputStyle: 'input',
        emitSchemaFile: allInputPath,
      });
      const allInputSdl = await readFile(allInputPath, 'utf8');
      expect(allInputSdl).toContain('createMode(input: CreateModeInput!): ModeItem!');
      expect(allInputSdl).toContain('searchModes(input: SearchModesInput): [ModeItem!]!');

      const res = await allInputYoga.fetch(
        new Request('http://localhost/graphql', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ query: '{ searchModes { label } }' }),
        }),
      );
      expect(await res.json()).toEqual({ data: { searchModes: [{ label: 'all' }] } });
    } finally {
      await rm(tempDir, { recursive: true, force: true });
    }
  });
});

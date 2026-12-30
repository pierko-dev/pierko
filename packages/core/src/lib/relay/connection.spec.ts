import { connectionFromArray } from 'graphql-relay';
import 'reflect-metadata';
import { getMetadataStorage, Int, ObjectType } from 'type-graphql';
import { describe, expect, it } from 'vitest';

import { PierkoObject } from '../object/index.ts';

import { ConnectionArgs } from './connection-args.ts';
import {
  Connection,
  connectionFromPromisedTuple,
  connectionFromTuple,
  connectionHasTotalCount,
  getOrCreateNodeConnection,
  resolveConnectionResponse,
} from './connection.ts';
import { Edge } from './edge.ts';
import { PageInfo } from './page-info.ts';

const items = [
  { id: '1', name: 'A' },
  { id: '2', name: 'B' },
  { id: '3', name: 'C' },
];

describe('Relay Connection', () => {
  it('derives the GraphQL ObjectType name automatically from Edge(Node) and named subclasses', () => {
    @ObjectType()
    class ConnectionSampleItem {
      id!: string;
    }

    const DirectEdge = Edge(ConnectionSampleItem);
    const DirectConnection = Connection(DirectEdge);

    @ObjectType()
    class OrgMemberEdge extends DirectEdge {}
    const OrgMemberConnection = Connection(OrgMemberEdge);

    const ExplicitConnection = Connection(DirectEdge, 'CatalogConnection');

    const storage = getMetadataStorage();

    expect(DirectConnection.name).toBe('ConnectionSampleItemConnection');
    expect(
      storage.objectTypes.some((t) => t.target === DirectConnection && t.name === 'ConnectionSampleItemConnection'),
    ).toBe(true);

    expect(OrgMemberConnection.name).toBe('OrgMemberConnection');
    expect(storage.objectTypes.some((t) => t.target === OrgMemberConnection && t.name === 'OrgMemberConnection')).toBe(
      true,
    );

    expect(ExplicitConnection.name).toBe('CatalogConnection');
    expect(new DirectConnection()).toBeInstanceOf(DirectConnection);
  });

  it('throws for generic Edge or anonymous classes without an explicit name', () => {
    @ObjectType()
    class UnnamedEdgeNode {
      id!: string;
    }

    const BaseEdge = Edge(UnnamedEdgeNode);

    @ObjectType()
    class GenericEdge extends BaseEdge {}
    Object.defineProperty(GenericEdge, 'name', { value: 'Edge' });

    expect(() => Connection(GenericEdge)).toThrow('Connection(...) requires a named edge class or an explicit name.');

    const anonymousEdge = (() => class {})();
    Object.defineProperty(anonymousEdge, 'name', { value: '' });

    expect(() => Connection(anonymousEdge as never)).toThrow(
      'Connection(...) requires a named edge class or an explicit name.',
    );
  });

  it('registers pageInfo, edges, and Int totalCount fields and caches connections per node and options', () => {
    class RelayWidget extends PierkoObject {
      id!: string;
      title!: string;
    }

    const RelayWidgetEdge = Edge(RelayWidget);
    const RelayWidgetConnection = Connection(RelayWidgetEdge);

    const fields = getMetadataStorage().fields.filter((field) => field.target === RelayWidgetConnection);
    expect(fields.map((field) => field.name)).toEqual(expect.arrayContaining(['pageInfo', 'edges', 'totalCount']));
    expect(fields.find((field) => field.name === 'pageInfo')?.getType()).toBe(PageInfo);
    expect(fields.find((field) => field.name === 'edges')?.getType()).toBe(RelayWidgetEdge);
    expect(fields.find((field) => field.name === 'totalCount')?.getType()).toBe(Int);

    const cachedA = getOrCreateNodeConnection(RelayWidget);
    const cachedB = getOrCreateNodeConnection(RelayWidget);
    const cachedNoTotal = getOrCreateNodeConnection(RelayWidget, { totalCount: false });
    expect(cachedA).toBe(cachedB);
    expect(cachedA).not.toBe(cachedNoTotal);
  });

  it('supports default, nullable, and omitted totalCount options', async () => {
    @ObjectType()
    class FeedEntry {
      id!: string;
    }

    const FeedEntryEdge = Edge(FeedEntry);

    const DefaultConnection = Connection(FeedEntryEdge, { name: 'DefaultFeed' });
    const NoTotalConnection = Connection(FeedEntryEdge, { name: 'FeedStream', totalCount: false });
    const NullableConnection = Connection(FeedEntryEdge, { name: 'NullableFeed', totalCount: 'nullable' });

    const storage = getMetadataStorage();
    const getTotalCountMeta = (target: object) =>
      storage.fields.find((field) => field.target === target && field.name === 'totalCount');

    expect(NoTotalConnection.name).toBe('FeedStreamConnection');
    expect(getTotalCountMeta(NoTotalConnection)).toBeUndefined();
    expect(getTotalCountMeta(DefaultConnection)?.typeOptions.nullable).toBe(false);
    expect(getTotalCountMeta(NullableConnection)?.typeOptions.nullable).toBe(true);
    expect(connectionHasTotalCount(DefaultConnection)).toBe(true);
    expect(connectionHasTotalCount(NullableConnection)).toBe(true);
    expect(connectionHasTotalCount(NoTotalConnection)).toBe(false);

    // Omitted mode strips any accidental totalCount when resolving the connection response
    const baseSlice = connectionFromArray([new FeedEntry()], new ConnectionArgs());
    const omittedInstance = await resolveConnectionResponse(
      { ...baseSlice, totalCount: 5 },
      { isConnection: true, hasTotalCount: connectionHasTotalCount(NoTotalConnection) },
    );
    expect('totalCount' in omittedInstance).toBe(false);
  });
});

describe('connectionFromTuple', () => {
  it('builds a connection from a tuple while preserving totalCount', () => {
    const args = Object.assign(new ConnectionArgs(), { first: 2 });
    const connection = connectionFromTuple([items, 10], args);

    expect(connection.totalCount).toBe(10);
    expect(connection.edges).toHaveLength(2);
    expect(connection.edges.map((edge) => edge.node)).toEqual([items[0], items[1]]);
    expect(connection.pageInfo.hasNextPage).toBe(true);
    expect(connection.pageInfo.hasPreviousPage).toBe(false);
    expect(connection.pageInfo.startCursor).toBe(connection.edges[0].cursor);
    expect(connection.pageInfo.endCursor).toBe(connection.edges[1].cursor);
  });

  it('paginates forward with after cursor and backward with last/before', () => {
    const firstPage = connectionFromTuple([items, 3], { first: 1 });
    const nextPage = connectionFromTuple([items, 3], { first: 2, after: firstPage.pageInfo.endCursor });

    expect(nextPage.edges.map((edge) => edge.node)).toEqual([items[1], items[2]]);
    expect(nextPage.pageInfo.hasNextPage).toBe(false);

    const prevPage = connectionFromTuple([items, 3], { last: 1, before: nextPage.pageInfo.endCursor });
    expect(prevPage.edges.map((edge) => edge.node)).toEqual([items[1]]);
  });
});

describe('connectionFromPromisedTuple', () => {
  it('builds a connection from a promised [nodes, totalCount] tuple', async () => {
    const connection = await connectionFromPromisedTuple(Promise.resolve([items, 42]));

    expect(connection.totalCount).toBe(42);
    expect(connection.edges).toHaveLength(3);
    expect(connection.pageInfo.hasNextPage).toBe(false);
    expect(connection.pageInfo.hasPreviousPage).toBe(false);
  });

  it('preserves a lazy totalCount thunk without executing it eagerly', async () => {
    let countCalls = 0;
    const withLazyTotal = await connectionFromPromisedTuple(
      Promise.resolve([
        items,
        async () => {
          countCalls += 1;
          return 99;
        },
      ]),
    );

    expect(countCalls).toBe(0);
    expect(await withLazyTotal.totalCount()).toBe(99);
    expect(countCalls).toBe(1);
  });
});

describe('resolveConnectionResponse', () => {
  it('resolves lazy totalCount thunks and strips disabled totalCount for Connection responses', async () => {
    const baseSlice = connectionFromArray([{ id: '1' }], {});

    let calls = 0;
    const lazySlice = {
      ...baseSlice,
      totalCount: async () => {
        calls += 1;
        return 12;
      },
    };

    const resolvedJson = await resolveConnectionResponse(lazySlice, { isConnection: true, hasTotalCount: true });
    expect(resolvedJson.totalCount).toBe(12);
    expect(calls).toBe(1);

    const stripped = await resolveConnectionResponse({ ...baseSlice, totalCount: 5 }, { isConnection: true, hasTotalCount: false });
    expect('totalCount' in stripped).toBe(false);
  });

  it('returns non-connection values untouched', async () => {
    const plain = { totalCount: () => 5 };
    expect(await resolveConnectionResponse(plain)).toBe(plain);
  });
});

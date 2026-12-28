import { connectionFromArray } from 'graphql-relay';
import 'reflect-metadata';
import { getMetadataStorage, Int, ObjectType } from 'type-graphql';
import { describe, expect, it } from 'vitest';

import { PierkoObject } from '../object/index.ts';

import { ConnectionArgs } from './connection-args.ts';
import { Connection, connectionFromPromisedTuple, connectionFromTuple, resolveConnectionResponse } from './connection.ts';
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
    expect(storage.objectTypes.some((t) => t.target === OrgMemberConnection && t.name === 'OrgMemberConnection')).toBe(true);

    expect(ExplicitConnection.name).toBe('CatalogConnection');
    expect(new DirectConnection()).toBeInstanceOf(PierkoObject);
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

  it('registers pageInfo, edges, and Int totalCount fields and hydrates instances via create()', () => {
    @ObjectType()
    class RelayWidget {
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

    const widgets = [
      Object.assign(new RelayWidget(), { id: 'w-1', title: 'Alpha' }),
      Object.assign(new RelayWidget(), { id: 'w-2', title: 'Beta' }),
    ];

    const result = connectionFromTuple([widgets, widgets.length], new ConnectionArgs());
    const connection = RelayWidgetConnection.create(result);

    expect(connection).toBeInstanceOf(RelayWidgetConnection);
    expect(connection).toBeInstanceOf(PierkoObject);
    expect(connection.totalCount).toBe(2);
    expect(connection.edges.map((edge) => edge.node)).toEqual(widgets);
  });

  it('supports default, nullable, and omitted totalCount options', () => {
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

    // Omitted mode strips any accidental totalCount passed to create()
    const baseSlice = connectionFromArray([new FeedEntry()], new ConnectionArgs());
    const omittedInstance = NoTotalConnection.create({ ...baseSlice, ...({ totalCount: 5 } as object) });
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
    const firstPage = connectionFromTuple([items, 3], Object.assign(new ConnectionArgs(), { first: 1 }));
    const nextPage = connectionFromTuple(
      [items, 3],
      Object.assign(new ConnectionArgs(), { first: 2, after: firstPage.pageInfo.endCursor ?? undefined }),
    );

    expect(nextPage.edges.map((edge) => edge.node)).toEqual([items[1], items[2]]);
    expect(nextPage.pageInfo.hasNextPage).toBe(false);

    const prevPage = connectionFromTuple(
      [items, 3],
      Object.assign(new ConnectionArgs(), { last: 1, before: nextPage.pageInfo.endCursor ?? undefined }),
    );
    expect(prevPage.edges.map((edge) => edge.node)).toEqual([items[1]]);
  });
});

describe('connectionFromPromisedTuple', () => {
  it('builds a connection from a promised [nodes, totalCount] tuple', async () => {
    const connection = await connectionFromPromisedTuple(Promise.resolve([items, 42]), new ConnectionArgs());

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
      new ConnectionArgs(),
    );

    expect(countCalls).toBe(0);
    expect(await withLazyTotal.totalCount()).toBe(99);
    expect(countCalls).toBe(1);
  });
});

describe('resolveConnectionResponse', () => {
  it('resolves lazy totalCount thunks on Connection instances', async () => {
    @ObjectType()
    class ResolvedFeedEntry {
      id!: string;
    }

    const ResolvedFeedConnection = Connection(Edge(ResolvedFeedEntry), { name: 'ResolvedFeed' });
    const baseSlice = connectionFromArray([new ResolvedFeedEntry()], new ConnectionArgs());

    let calls = 0;
    const lazyInstance = ResolvedFeedConnection.create({
      ...baseSlice,
      totalCount: async () => {
        calls += 1;
        return 12;
      },
    });
    expect(calls).toBe(0);

    const resolvedJson = await resolveConnectionResponse(lazyInstance);
    expect(resolvedJson.totalCount).toBe(12);
    expect(calls).toBe(1);
  });

  it('returns non-connection values untouched', async () => {
    const plain = { totalCount: () => 5 };
    expect(await resolveConnectionResponse(plain)).toBe(plain);
  });
});

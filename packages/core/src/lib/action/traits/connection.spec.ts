import 'reflect-metadata';
import { Int } from 'type-graphql';
import { describe, expect, expectTypeOf, it } from 'vitest';

import { Entity, Property } from '../../entity/index.ts';
import { PierkoObject } from '../../object/index.ts';
import { ConnectionArgs } from '../../relay/index.ts';
import { Action, getActionProperties, type PierkoActionTrait } from '../action.ts';
import { hydrateAction } from '../hydrate.ts';
import { getActionMetadata, validateAction } from '../metadata.ts';

import { WithConnection } from './connection.ts';
import { WithNullable } from './schema.ts';

class CatalogBook extends Entity() {
  @Property(() => String)
  title!: string;
}

class CatalogAuthor extends Entity() {
  @Property(() => String)
  fullName!: string;
}

class CatalogSummary extends PierkoObject {
  @Property(() => String)
  label!: string;
}

describe('WithConnection', () => {
  it('attaches typed pagination fields, this.connectionArgs, bound connectionFrom* helpers, and exact node type safety', async () => {
    const books = [
      Object.assign(new CatalogBook(), { id: 'b-1', title: 'Dune' }),
      Object.assign(new CatalogBook(), { id: 'b-2', title: 'Foundation' }),
    ];

    class ListBooksAction extends Action(() => CatalogBook, WithConnection()) {
      @Property(() => String, { nullable: true })
      search?: string | null;

      async handle() {
        expectTypeOf(this.first).toEqualTypeOf<number | null | undefined>();
        expectTypeOf(this.after).toEqualTypeOf<string | null | undefined>();
        expectTypeOf(this.last).toEqualTypeOf<number | null | undefined>();
        expectTypeOf(this.before).toEqualTypeOf<string | null | undefined>();
        expectTypeOf(this.connectionArgs).toEqualTypeOf<ConnectionArgs>();

        return this.connectionFromTuple([books, books.length]);
      }
    }

    // Compile-time check: returning wrong entity type in a WithConnection() action fails typecheck
    class WrongNodeAction extends Action(() => CatalogBook, WithConnection()) {
      // @ts-expect-error CatalogAuthor is not assignable to CatalogBook
      handle() {
        const authors = [Object.assign(new CatalogAuthor(), { id: 'a-1', fullName: 'Frank Herbert' })];
        return this.connectionFromTuple([authors, authors.length]);
      }
    }
    void WrongNodeAction;

    const props = getActionProperties(ListBooksAction);
    expect(props.map(({ name }) => name)).toEqual(['first', 'after', 'last', 'before', 'search']);
    expect(props.find(({ name }) => name === 'first')?.type()).toBe(Int);
    expect(props.find(({ name }) => name === 'last')?.type()).toBe(Int);

    const hydrated = hydrateAction(ListBooksAction, { first: '1', search: 'dune' });
    expect(hydrated.first).toBe(1);
    expect(hydrated.connectionArgs).toBeInstanceOf(ConnectionArgs);
    expect(hydrated.connectionArgs).toMatchObject({ first: 1 });

    const page = await hydrated.handle();
    expect(page.totalCount).toBe(2);
    expect(page.edges).toHaveLength(1);
    expect(page.edges[0].node.title).toBe('Dune');
    expect(page.pageInfo.hasNextPage).toBe(true);
  });

  it('works identically for PierkoObject return types and supports promised helpers & WithNullable()', async () => {
    const summaries = [CatalogSummary.create({ label: 'Alpha' }), CatalogSummary.create({ label: 'Beta' })];

    class ListSummariesAction extends Action(
      () => CatalogSummary,
      WithConnection({ totalCount: true }),
      WithNullable(),
    ) {
      async handle() {
        return this.connectionFromPromisedTuple(Promise.resolve([summaries, summaries.length] as const));
      }
    }

    class StreamSummariesAction extends Action(() => CatalogSummary, WithConnection({ totalCount: false })) {
      async handle() {
        return this.connectionFromPromisedArray(Promise.resolve(summaries));
      }
    }

    const summaryRes = await hydrateAction(ListSummariesAction, { first: 1 }).handle();
    expect(summaryRes?.totalCount).toBe(2);
    expect(summaryRes?.edges[0].node.label).toBe('Alpha');

    const streamRes = await hydrateAction(StreamSummariesAction, { first: 1 }).handle();
    expect(streamRes.edges).toHaveLength(1);
    expect('totalCount' in streamRes).toBe(false);
  });

  it('supports pagination direction, pagination.input grouping, and pagination: false', () => {
    class ForwardAction extends Action(
      () => CatalogBook,
      WithConnection({ pagination: { direction: 'forward', input: true } }),
    ) {
      handle() {
        expectTypeOf(this.first).toEqualTypeOf<number | null | undefined>();
        expectTypeOf(this.after).toEqualTypeOf<string | null | undefined>();
        return this.connectionFromArray([]);
      }
    }

    class BackwardAction extends Action(
      () => CatalogBook,
      WithConnection({ pagination: { direction: 'backward' } }),
    ) {
      handle() {
        expectTypeOf(this.last).toEqualTypeOf<number | null | undefined>();
        expectTypeOf(this.before).toEqualTypeOf<string | null | undefined>();
        return this.connectionFromArray([]);
      }
    }

    class FixedFeedAction extends Action(() => CatalogBook, WithConnection({ pagination: false })) {
      handle() {
        return this.connectionFromArray([]);
      }
    }

    expect(getActionProperties(ForwardAction).map(({ name }) => name)).toEqual(['first', 'after']);
    expect(getActionMetadata(ForwardAction).connection).toEqual({
      pagination: { direction: 'forward', input: true },
    });

    expect(getActionProperties(BackwardAction).map(({ name }) => name)).toEqual(['last', 'before']);
    expect(getActionProperties(FixedFeedAction)).toEqual([]);
    expect(getActionMetadata(FixedFeedAction).connection).toEqual({ pagination: false });
  });

  it('rejects WithConnection on void actions (compile time & runtime) or array return types in validateAction()', () => {
    // @ts-expect-error WithConnection requires a returning Action
    const _badVoidConnection = () => Action(WithConnection());
    void _badVoidConnection;

    // Runtime defense-in-depth for untyped callers
    class VoidConnectionAction extends Action(WithConnection() as unknown as PierkoActionTrait) {
      handle() {
        // noop
      }
    }

    class ArrayConnectionAction extends Action(() => [CatalogBook], WithConnection()) {
      handle() {
        return this.connectionFromArray([]);
      }
    }

    expect(() => validateAction(VoidConnectionAction)).toThrow(
      'Action "VoidConnectionAction" using WithConnection(...) must declare a node return type',
    );
    expect(() => validateAction(ArrayConnectionAction)).toThrow(
      'Action "ArrayConnectionAction" combines WithConnection(...) with an array return type',
    );
  });
});

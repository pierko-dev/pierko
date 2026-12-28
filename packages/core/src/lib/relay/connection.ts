import {
  connectionFromArray,
  type Connection as RelayConnection,
  type Edge as RelayEdge,
} from 'graphql-relay';
import { type ClassType, Field, Int, ObjectType } from 'type-graphql';

import { PierkoObject, type PierkoObjectClass } from '../object/index.ts';
import type { Awaitable } from '../types.ts';

import { ConnectionArgs } from './connection-args.ts';
import { PageInfo } from './page-info.ts';

const PIERKO_CONNECTION = Symbol('pierko:connection');

export type PierkoConnectionTotalCountOption = boolean | 'nullable';

export type PierkoConnectionOptions<TTotalCount extends PierkoConnectionTotalCountOption = true> = {
  /** Optional GraphQL schema base name override (defaults to the Edge/Node class name). */
  name?: string;
  /**
   * Controls whether `totalCount` is exposed on the Connection:
   * - `true` (default): required `Int!`, accepts a `number` or lazy `() => Awaitable<number>`
   * - `'nullable'`: nullable `Int`, optional `number` or lazy `() => Awaitable<number | null | undefined>`
   * - `false`: omits `totalCount` completely from the schema and type (e.g. feeds/streams)
   */
  totalCount?: TTotalCount;
};

type TotalCountValue<T extends number | null | undefined = number> = T | (() => Awaitable<T>);
type AnyTotalCount = TotalCountValue<number | null | undefined>;
type TotalCountFn<T extends number | null | undefined = number | null | undefined> = () => Awaitable<T>;

type TotalCountFieldMap = {
  true: { totalCount: TotalCountValue };
  nullable: { totalCount?: AnyTotalCount };
  false: Record<never, never>;
};

type TotalCountField<T extends PierkoConnectionTotalCountOption> = TotalCountFieldMap[`${T}`];

const isTotalCountFn = (value: unknown): value is TotalCountFn => typeof value === 'function';

const resolveConnectionBaseName = (edgeClass: ClassType, explicitName?: string) => {
  const fromExplicit = explicitName?.trim();

  if (fromExplicit) {
    return fromExplicit.replace(/Connection$/, '') || fromExplicit;
  }

  const baseName = edgeClass.name.replace(/Edge$/, '').trim();

  if (baseName) {
    return baseName;
  }

  throw new Error('Connection(...) requires a named edge class or an explicit name.');
};

/**
 * Resolves lazy `totalCount` thunks on Pierko Connection instances for REST/JSON serialization.
 */
export const resolveConnectionResponse = async <T>(value: T) => {
  if (
    typeof value === 'object' &&
    value !== null &&
    PIERKO_CONNECTION in value &&
    'totalCount' in value &&
    isTotalCountFn(value.totalCount)
  ) {
    return { ...value, totalCount: await value.totalCount() };
  }

  return value;
};

/**
 * Creates a concrete GraphQL Relay Connection `@ObjectType` class for `EdgeClass`,
 * automatically deriving `<BaseName>Connection` from `EdgeClass` (or an explicit `name` / options object).
 */
export function Connection<
  EdgeType extends RelayEdge<unknown>,
  const TTotalCount extends PierkoConnectionTotalCountOption = true,
>(
  EdgeClass: ClassType<EdgeType>,
  nameOrOptions?: string | PierkoConnectionOptions<TTotalCount>,
): PierkoObjectClass<RelayConnection<EdgeType['node']> & TotalCountField<TTotalCount>> {
  const options = typeof nameOrOptions === 'string' ? { name: nameOrOptions } : (nameOrOptions ?? {});

  const connectionName = `${resolveConnectionBaseName(EdgeClass, options.name)}Connection`;
  const hasTotalCount = options.totalCount !== false;
  const isTotalCountNullable = options.totalCount === 'nullable';

  @ObjectType(connectionName)
  class ConnectionClass extends PierkoObject implements RelayConnection<EdgeType['node']> {
    readonly [PIERKO_CONNECTION] = true;

    @Field(() => PageInfo)
    pageInfo!: PageInfo;

    @Field(() => [EdgeClass])
    edges!: Array<EdgeType>;

    declare totalCount: TotalCountValue;

    static override create<T extends PierkoObject>(this: new () => T, data?: Partial<T>): T {
      const instance = Object.assign(new this(), data);

      if (!hasTotalCount && 'totalCount' in instance) {
        delete instance.totalCount;
      }

      return instance;
    }
  }

  if (hasTotalCount) {
    Field(() => Int, { nullable: isTotalCountNullable, simple: true })(ConnectionClass.prototype, 'totalCount');
  }

  Object.defineProperty(ConnectionClass, 'name', { value: connectionName });

  return ConnectionClass;
}

export const connectionFromTuple = <T, C extends AnyTotalCount>(
  [items, totalCount]: readonly [ReadonlyArray<T>, C],
  args: ConnectionArgs,
) => ({ ...connectionFromArray(items, args), totalCount });

export const connectionFromPromisedTuple = async <T, C extends AnyTotalCount>(
  response: Promise<readonly [ReadonlyArray<T>, C]>,
  args: ConnectionArgs,
) => connectionFromTuple(await response, args);

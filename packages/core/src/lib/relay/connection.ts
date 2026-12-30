import {
  connectionFromArray,
  type Connection as RelayConnection,
  type ConnectionArguments,
  type Edge as RelayEdge,
} from 'graphql-relay';
import { type ClassType, Field, Int, ObjectType } from 'type-graphql';

import type { BaseEntity } from '../entity/entity.ts';
import type { PierkoObject } from '../object/object.ts';
import type { Awaitable } from '../types.ts';

import { Edge } from './edge.ts';
import { PageInfo } from './page-info.ts';

const PIERKO_CONNECTION_CLASS = Symbol('pierko:connection:class');
const PIERKO_CONNECTION_HAS_TOTAL_COUNT = Symbol('pierko:connection:has-total-count');

export type PierkoConnectionTotalCountOption = boolean | 'nullable';

export type PierkoConnectionNode = BaseEntity | PierkoObject;

export type PierkoConnectionOptions<TotalCount extends PierkoConnectionTotalCountOption = true> = {
  /** Optional GraphQL schema base name override (defaults to the Edge/Node class name). */
  name?: string;
  /**
   * Controls whether `totalCount` is exposed on the Connection:
   * - `true` (default): required `Int!`, accepts a `number` or lazy `() => Awaitable<number>`
   * - `'nullable'`: nullable `Int`, optional `number` or lazy `() => Awaitable<number | null | undefined>`
   * - `false`: omits `totalCount` completely from the schema and type (e.g. feeds/streams)
   */
  totalCount?: TotalCount;
};

export type TotalCountValue<Value extends number | null | undefined = number> = Value | (() => Awaitable<Value>);
type AnyTotalCount = TotalCountValue<number | null | undefined>;
type TotalCountFn<Value extends number | null | undefined = number | null | undefined> = () => Awaitable<Value>;

type TotalCountFieldMap = {
  true: { totalCount: TotalCountValue };
  nullable: { totalCount?: AnyTotalCount };
  false: Record<never, never>;
};

export type TotalCountField<TotalCount extends PierkoConnectionTotalCountOption> = TotalCountFieldMap[`${TotalCount}`];

export type PierkoConnectionValue<
  Node = unknown,
  TotalCount extends PierkoConnectionTotalCountOption = true,
> = RelayConnection<Node> & TotalCountField<TotalCount>;

export type PierkoConnectionClass<
  Node = unknown,
  TotalCount extends PierkoConnectionTotalCountOption = true,
> = (new () => PierkoConnectionValue<Node, TotalCount>) & {
  readonly [PIERKO_CONNECTION_CLASS]: true;
  readonly [PIERKO_CONNECTION_HAS_TOTAL_COUNT]: boolean;
};

const isTotalCountFn = (value: unknown): value is TotalCountFn => typeof value === 'function';

export const isPierkoConnectionClass = (value: unknown): value is PierkoConnectionClass<unknown, 'nullable'> =>
  typeof value === 'function' && PIERKO_CONNECTION_CLASS in value && value[PIERKO_CONNECTION_CLASS] === true;

export const connectionHasTotalCount = (value: unknown) =>
  isPierkoConnectionClass(value) ? value[PIERKO_CONNECTION_HAS_TOTAL_COUNT] : true;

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

export type ResolveConnectionResponseOptions = {
  /** Whether the action returns a Relay Connection. */
  isConnection?: boolean;
  /** Whether the Connection schema exposes `totalCount` (when `false`, any `totalCount` property is stripped). */
  hasTotalCount?: boolean;
};

/**
 * Resolves lazy `totalCount` thunks on Pierko Connection responses for REST/JSON serialization
 * and strips `totalCount` when disabled on the Connection type.
 */
export const resolveConnectionResponse = async <Response>(
  value: Response,
  options: ResolveConnectionResponseOptions = {},
) => {
  if (typeof value !== 'object' || value === null || !options.isConnection) {
    return value;
  }

  if (options.hasTotalCount === false) {
    if ('totalCount' in value) {
      return Object.fromEntries(Object.entries(value).filter(([key]) => key !== 'totalCount')) as Response;
    }

    return value;
  }

  if ('totalCount' in value && isTotalCountFn(value.totalCount)) {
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
  const TotalCount extends PierkoConnectionTotalCountOption = true,
>(
  EdgeClass: ClassType<EdgeType>,
  nameOrOptions?: string | PierkoConnectionOptions<TotalCount>,
): PierkoConnectionClass<EdgeType['node'], TotalCount> {
  const options = typeof nameOrOptions === 'string' ? { name: nameOrOptions } : (nameOrOptions ?? {});

  const connectionName = `${resolveConnectionBaseName(EdgeClass, options.name)}Connection`;
  const hasTotalCount = options.totalCount !== false;
  const isTotalCountNullable = options.totalCount === 'nullable';

  @ObjectType(connectionName)
  class ConnectionClass implements RelayConnection<EdgeType['node']> {
    static readonly [PIERKO_CONNECTION_CLASS] = true as const;
    static readonly [PIERKO_CONNECTION_HAS_TOTAL_COUNT] = hasTotalCount;

    @Field(() => PageInfo)
    pageInfo!: PageInfo;

    @Field(() => [EdgeClass])
    edges!: Array<EdgeType>;

    declare totalCount: TotalCountValue;
  }

  if (hasTotalCount) {
    Field(() => Int, { nullable: isTotalCountNullable, simple: true })(ConnectionClass.prototype, 'totalCount');
  }

  Object.defineProperty(ConnectionClass, 'name', { value: connectionName });

  return ConnectionClass;
}

const nodeEdgeCache = new WeakMap<object, ClassType<RelayEdge<unknown>>>();
const nodeConnectionCache = new WeakMap<object, Map<string, PierkoConnectionClass<unknown, 'nullable'>>>();

const getOrCreateNodeEdge = <Node extends PierkoConnectionNode>(NodeClass: ClassType<Node>) => {
  const cached = nodeEdgeCache.get(NodeClass);

  if (cached) {
    return cached as ClassType<RelayEdge<Node>>;
  }

  const NodeEdge = Edge(NodeClass);
  nodeEdgeCache.set(NodeClass, NodeEdge);

  return NodeEdge;
};

/**
 * Lazily creates and caches a Relay `Edge` + `Connection` `@ObjectType` class for a node class (`Entity` or `PierkoObject`).
 */
export const getOrCreateNodeConnection = <Node extends PierkoConnectionNode>(
  NodeClass: ClassType<Node>,
  options: PierkoConnectionOptions<PierkoConnectionTotalCountOption> = {},
): PierkoConnectionClass<Node, 'nullable'> => {
  const totalCount = options.totalCount ?? true;
  const cacheKey = `${options.name ?? ''}:${String(totalCount)}`;
  const byNode = nodeConnectionCache.get(NodeClass);
  const cached = byNode?.get(cacheKey);

  if (cached) {
    return cached as PierkoConnectionClass<Node, 'nullable'>;
  }

  const NodeEdge = getOrCreateNodeEdge(NodeClass);
  const NodeConnection: PierkoConnectionClass<Node, 'nullable'> = Connection(NodeEdge, {
    name: options.name,
    totalCount,
  });

  if (byNode) {
    byNode.set(cacheKey, NodeConnection);
  } else {
    nodeConnectionCache.set(NodeClass, new Map([[cacheKey, NodeConnection]]));
  }

  return NodeConnection;
};

export const connectionFromTuple = <Item, Count extends AnyTotalCount>(
  [items, totalCount]: readonly [ReadonlyArray<Item>, Count],
  args: ConnectionArguments = {},
) => ({ ...connectionFromArray(items, args), totalCount });

export const connectionFromPromisedTuple = async <Item, Count extends AnyTotalCount>(
  response: Promise<readonly [ReadonlyArray<Item>, Count]>,
  args: ConnectionArguments = {},
) => connectionFromTuple(await response, args);

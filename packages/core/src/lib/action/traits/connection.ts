import { type ConnectionCursor, connectionFromArray, connectionFromPromisedArray } from 'graphql-relay';
import { Int } from 'type-graphql';

import { type PropertyMetadata, recordPropertyMetadata } from '../../entity/property.ts';
import {
  connectionFromPromisedTuple,
  connectionFromTuple,
  type PierkoConnectionTotalCountOption,
  type TotalCountValue,
} from '../../relay/connection.ts';
import { ConnectionArgs } from '../../relay/index.ts';
import { createActionMixin, type PierkoActionTrait } from '../action.ts';
import { ACTION_METADATA, mergeActionMetadata, registerActionValidator } from '../metadata.ts';

export type ConnectionPaginationDirection = 'both' | 'forward' | 'backward';
export type ConnectionPaginationInputOption = boolean | { argName?: string; typeName?: string };

export type ConnectionPaginationConfig =
  | false
  | {
      direction?: ConnectionPaginationDirection;
      input?: ConnectionPaginationInputOption;
    };

export type ActionConnectionConfig = {
  name?: string;
  totalCount?: PierkoConnectionTotalCountOption;
  pagination?: ConnectionPaginationConfig;
};

declare module '../metadata.ts' {
  interface ActionMetadataConfig {
    connection?: ActionConnectionConfig;
  }
}

registerActionValidator(({ actionName, metadata }) => {
  if (!metadata.connection) {
    return;
  }

  if (!metadata.returnType) {
    throw new Error(
      `Action "${actionName}" using WithConnection(...) must declare a node return type with Action.Returning(() => NodeClass, WithConnection(...)).`,
    );
  }

  if (Array.isArray(metadata.returnType())) {
    throw new Error(
      `Action "${actionName}" combines WithConnection(...) with an array return type; pass the node class directly (Action.Returning(() => NodeClass, WithConnection(...))).`,
    );
  }
});

export type ForwardConnectionArgsProps = {
  first?: number | null;
  after?: ConnectionCursor | null;
};

export type BackwardConnectionArgsProps = {
  last?: number | null;
  before?: ConnectionCursor | null;
};

export type FullConnectionArgsProps = ForwardConnectionArgsProps & BackwardConnectionArgsProps;

const FORWARD_CONNECTION_ARGS = [
  {
    name: 'first',
    type: () => Int,
    nullable: true,
    options: { nullable: true, field: { description: 'Paginate first' } },
  },
  {
    name: 'after',
    type: () => String,
    nullable: true,
    options: { nullable: true, field: { description: 'Paginate after opaque cursor' } },
  },
] satisfies ReadonlyArray<PropertyMetadata>;

const BACKWARD_CONNECTION_ARGS = [
  {
    name: 'last',
    type: () => Int,
    nullable: true,
    options: { nullable: true, field: { description: 'Paginate last' } },
  },
  {
    name: 'before',
    type: () => String,
    nullable: true,
    options: { nullable: true, field: { description: 'Paginate before opaque cursor' } },
  },
] satisfies ReadonlyArray<PropertyMetadata>;

const CONNECTION_ARGS_BY_DIRECTION = {
  forward: FORWARD_CONNECTION_ARGS,
  backward: BACKWARD_CONNECTION_ARGS,
  both: [...FORWARD_CONNECTION_ARGS, ...BACKWARD_CONNECTION_ARGS],
} satisfies Record<ConnectionPaginationDirection, ReadonlyArray<PropertyMetadata>>;

export const getConnectionArgFields = (direction: ConnectionPaginationDirection = 'both') =>
  CONNECTION_ARGS_BY_DIRECTION[direction];

class ConnectionHelpers extends ConnectionArgs {
  get connectionArgs() {
    return ConnectionArgs.create(this);
  }

  connectionFromArray<Item>(data: ReadonlyArray<Item>) {
    return connectionFromArray(data, this.connectionArgs);
  }

  connectionFromPromisedArray<Item>(dataPromise: Promise<ReadonlyArray<Item>>) {
    return connectionFromPromisedArray(dataPromise, this.connectionArgs);
  }

  connectionFromTuple<Item, Count extends TotalCountValue<number | null | undefined>>(
    tuple: readonly [ReadonlyArray<Item>, Count],
  ) {
    return connectionFromTuple(tuple, this.connectionArgs);
  }

  connectionFromPromisedTuple<Item, Count extends TotalCountValue<number | null | undefined>>(
    response: Promise<readonly [ReadonlyArray<Item>, Count]>,
  ) {
    return connectionFromPromisedTuple(response, this.connectionArgs);
  }
}

const connectionHelperDescriptors = Object.fromEntries(
  Object.entries(Object.getOwnPropertyDescriptors(ConnectionHelpers.prototype)).filter(([key]) => key !== 'constructor'),
);

export type ConnectionActionHelpers = Omit<ConnectionHelpers, keyof ConnectionArgs>;

export type ConnectionPaginationOptions<Direction extends ConnectionPaginationDirection = 'both'> = {
  /** Pagination direction(s) to declare (default: `'both'`). */
  direction?: Direction;
  /**
   * Group GraphQL pagination arguments into a reusable input type (default: `false`, keeping flat Relay args).
   * REST always binds pagination fields as flat query parameters.
   * Pass `true` for `pagination: ConnectionArgsInput`, or `{ argName?, typeName? }` to customize names.
   */
  input?: ConnectionPaginationInputOption;
};

export type WithConnectionOptions<
  TotalCount extends PierkoConnectionTotalCountOption = PierkoConnectionTotalCountOption,
  Pagination extends false | ConnectionPaginationOptions<ConnectionPaginationDirection> =
    ConnectionPaginationOptions<'both'>,
> = {
  /** Optional GraphQL schema base name override (defaults to the node class name). */
  name?: string;
  /**
   * Override `totalCount` on this connection (`true`, `'nullable'`, or `false`).
   * Defaults to Entity `WithTotalCount(...)` -> `db.connection.totalCount` -> `true`.
   */
  totalCount?: TotalCount;
  /**
   * Configure Relay cursor pagination arguments on this action:
   * - omitted / `{}`: flat bidirectional args (`first`, `after`, `last`, `before`)
   * - `false`: omit pagination args from the action
   * - `{ direction?: 'both' | 'forward' | 'backward', input?: true | { argName?, typeName? } }`
   */
  pagination?: Pagination;
};

type DirectionProps<Direction extends ConnectionPaginationDirection> = Direction extends 'forward'
  ? ForwardConnectionArgsProps
  : Direction extends 'backward'
    ? BackwardConnectionArgsProps
    : FullConnectionArgsProps;

type ResolveConnectionTotalCount<Options> = Options extends {
  totalCount: infer TotalCount extends PierkoConnectionTotalCountOption;
}
  ? TotalCount
  : 'default';

type ResolveConnectionPaginationProps<Options> = Options extends { pagination: false }
  ? Record<never, never>
  : Options extends { pagination: { direction: infer Direction extends ConnectionPaginationDirection } }
    ? DirectionProps<Direction>
    : FullConnectionArgsProps;

type WithConnectionTrait<Options> = PierkoActionTrait<
  { readonly connection: ResolveConnectionTotalCount<Options> },
  ResolveConnectionPaginationProps<Options> & ConnectionActionHelpers
>;

/**
 * Turns an `Action.Returning(() => NodeClass, WithConnection(...))` into a Relay Connection action
 * for either an `Entity` or `PierkoObject`, with exact `NodeClass` type safety, automatic Relay pagination
 * arguments (`first`, `after`, `last`, `before`), `this.connectionArgs`, and bound `this.connectionFrom*` helpers.
 */
export const WithConnection = <
  const Options extends WithConnectionOptions<
    PierkoConnectionTotalCountOption,
    false | ConnectionPaginationOptions<ConnectionPaginationDirection>
  > = WithConnectionOptions<PierkoConnectionTotalCountOption, ConnectionPaginationOptions<'both'>>,
>(
  options?: Options,
): WithConnectionTrait<Options> => {
  const pagination =
    options?.pagination === false
      ? false
      : {
          direction: options?.pagination?.direction ?? ('both' as const),
          input: options?.pagination?.input,
        };

  return createActionMixin((BaseClass) => {
    abstract class ConnectionAction extends BaseClass {
      static override [ACTION_METADATA] = mergeActionMetadata(BaseClass[ACTION_METADATA], {
        connection: {
          name: options?.name,
          totalCount: options?.totalCount,
          pagination,
        },
      });
    }

    Object.defineProperties(ConnectionAction.prototype, connectionHelperDescriptors);

    if (pagination !== false) {
      for (const property of getConnectionArgFields(pagination.direction)) {
        recordPropertyMetadata(ConnectionAction, property);
      }
    }

    return ConnectionAction;
  }) as WithConnectionTrait<Options>;
};

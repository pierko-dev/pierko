import type { ConnectionArguments, ConnectionCursor } from 'graphql-relay';
import { ArgsType, Field, Int } from 'type-graphql';

const CONNECTION_ARG_KEYS = ['first', 'after', 'last', 'before'] as const;

@ArgsType()
export class ConnectionArgs implements ConnectionArguments {
  @Field(() => Int, { nullable: true, description: 'Paginate first' })
  first?: number | null;

  @Field(() => String, {
    nullable: true,
    description: 'Paginate after opaque cursor',
  })
  after?: ConnectionCursor | null;

  @Field(() => Int, { nullable: true, description: 'Paginate last' })
  last?: number | null;

  @Field(() => String, {
    nullable: true,
    description: 'Paginate before opaque cursor',
  })
  before?: ConnectionCursor | null;

  /**
   * Creates a `ConnectionArgs` instance copying only defined Relay pagination fields (`first`, `after`, `last`, `before`).
   */
  static create<Source extends ConnectionArguments>(source?: Source) {
    const args = new ConnectionArgs();

    if (!source) {
      return args;
    }

    for (const key of CONNECTION_ARG_KEYS) {
      const value = source[key];

      if (value !== undefined && value !== null) {
        Object.assign(args, { [key]: value });
      }
    }

    return args;
  }
}

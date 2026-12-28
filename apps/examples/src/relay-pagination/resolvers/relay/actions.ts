import {
  Action,
  BadRequestError,
  type ConnectionArgs,
  connectionFromArray,
  connectionFromTuple,
  fromGlobalId,
  NotFoundError,
  PierkoObject,
  Property,
  toGlobalId,
  WithPath,
} from 'pierko';
import { Int } from 'type-graphql';

import { ActivityEvent, Book, Review } from '../../entities/models.js';

export class GlobalIdPayload extends PierkoObject {
  @Property(() => String)
  id!: string;

  @Property(() => String)
  globalId!: string;
}

const buildConnectionArgs = (input: {
  first?: number | null;
  after?: string | null;
  last?: number | null;
  before?: string | null;
}): ConnectionArgs => ({
  ...(input.first != null ? { first: input.first } : {}),
  ...(input.after != null ? { after: input.after } : {}),
  ...(input.last != null ? { last: input.last } : {}),
  ...(input.before != null ? { before: input.before } : {}),
});

/**
 * Returns `Book.Connection` with a lazy `totalCount` thunk.
 * In GraphQL, `Book.count()` is ONLY executed when the client selects `totalCount`.
 * In REST, Pierko automatically awaits the thunk before serializing JSON.
 */
export class ListBooksAction extends Action.Returning(() => Book.Connection) {
  @Property(() => Int, { nullable: true })
  first?: number | null;

  @Property(() => String, { nullable: true })
  after?: string | null;

  @Property(() => Int, { nullable: true })
  last?: number | null;

  @Property(() => String, { nullable: true })
  before?: string | null;

  async handle() {
    const books = await Book.find({ order: { year: 'ASC' } });
    const args = buildConnectionArgs(this);

    const lazyTotalCount = async () => {
      console.log('[relay-pagination] Executing lazy Book.count() thunk');
      return Book.count();
    };

    return Book.Connection.create(connectionFromTuple([books, lazyTotalCount], args));
  }
}

export class GetBookGlobalIdAction extends Action.Returning(() => GlobalIdPayload, WithPath('/:id/global-id')) {
  @Property(() => String)
  id!: string;

  async handle() {
    const book = await Book.findOneBy({ id: this.id });

    if (!book) {
      throw new NotFoundError(`Book "${this.id}" not found`);
    }

    return GlobalIdPayload.create({ id: book.id, globalId: toGlobalId('Book', book.id) });
  }
}

export class GetBookByGlobalIdAction extends Action.Returning(() => Book, WithPath('/node/:globalId')) {
  @Property(() => String)
  globalId!: string;

  async handle() {
    const { id, type } = fromGlobalId(this.globalId);

    if (type !== 'Book') {
      throw new BadRequestError(`Expected a "Book" Global ID, got "${type}"`);
    }

    const book = await Book.findOneBy({ id });

    if (!book) {
      throw new NotFoundError(`Book "${id}" not found`);
    }

    return book;
  }
}

/**
 * Uses `WithTotalCount('nullable')`: `totalCount` is computed only when `includeTotal` is true,
 * otherwise `null` is returned without running a count query.
 */
export class ListReviewsAction extends Action.Returning(() => Review.Connection) {
  @Property(() => Int, { nullable: true })
  first?: number | null;

  @Property(() => String, { nullable: true })
  after?: string | null;

  @Property(() => Boolean, { defaultValue: true })
  includeTotal!: boolean;

  async handle() {
    const reviews = await Review.find({ order: { createdAt: 'ASC' } });
    const args = buildConnectionArgs(this);

    return Review.Connection.create(
      connectionFromTuple([reviews, this.includeTotal ? () => Review.count() : null], args),
    );
  }
}

/**
 * Uses `WithTotalCount(false)` and `connectionFromArray`: `totalCount` is omitted from
 * both the GraphQL schema and REST JSON responses.
 */
export class ListActivityEventsAction extends Action.Returning(() => ActivityEvent.Connection) {
  @Property(() => Int, { nullable: true })
  first?: number | null;

  @Property(() => String, { nullable: true })
  after?: string | null;

  async handle() {
    const events = await ActivityEvent.find({ order: { createdAt: 'DESC' } });
    const args = buildConnectionArgs(this);

    return ActivityEvent.Connection.create(connectionFromArray(events, args));
  }
}

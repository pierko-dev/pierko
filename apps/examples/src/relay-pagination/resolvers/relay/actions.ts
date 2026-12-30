import {
  Action,
  BadRequestError,
  fromGlobalId,
  NotFoundError,
  PierkoObject,
  Property,
  toGlobalId,
  WithConnection,
  WithPath,
} from 'pierko';

import { ActivityEvent, Book, Review } from '../../entities/models.js';

export class GlobalIdPayload extends PierkoObject {
  @Property(() => String)
  id!: string;

  @Property(() => String)
  globalId!: string;
}

/**
 * Returns a `BookConnection` with a lazy `totalCount` thunk.
 * In GraphQL, `Book.count()` is ONLY executed when the client selects `totalCount`.
 * In REST, Pierko automatically awaits the thunk before serializing JSON.
 */
export class ListBooksAction extends Action.Returning(() => Book, WithConnection()) {
  async handle() {
    const books = await Book.find({ order: { year: 'ASC' } });

    const lazyTotalCount = async () => {
      console.log('[relay-pagination] Executing lazy Book.count() thunk');
      return Book.count();
    };

    return this.connectionFromTuple([books, lazyTotalCount]);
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
export class ListReviewsAction extends Action.Returning(
  () => Review,
  WithConnection({ pagination: { direction: 'forward' } }),
) {
  @Property(() => Boolean, { defaultValue: true })
  includeTotal!: boolean;

  async handle() {
    const reviews = await Review.find({ order: { createdAt: 'ASC' } });

    return this.connectionFromTuple([reviews, this.includeTotal ? () => Review.count() : null]);
  }
}

/**
 * Uses `WithTotalCount(false)` and `this.connectionFromArray`: `totalCount` is omitted from
 * both the GraphQL schema and REST JSON responses.
 */
export class ListActivityEventsAction extends Action.Returning(
  () => ActivityEvent,
  WithConnection({ pagination: { direction: 'forward' } }),
) {
  async handle() {
    const events = await ActivityEvent.find({ order: { createdAt: 'DESC' } });

    return this.connectionFromArray(events);
  }
}

import { Entity, Property, WithTimestamps, WithTotalCount } from 'pierko';
import { Int } from 'type-graphql';

/**
 * Default Relay Connection: `Book.Connection` exposes a required `totalCount: Int!`.
 */
export class Book extends Entity(WithTimestamps) {
  @Property(() => String)
  title!: string;

  @Property(() => String)
  author!: string;

  @Property(() => Int)
  year!: number;
}

/**
 * Nullable `totalCount`: `Review.Connection` exposes `totalCount: Int` (can be omitted / null).
 */
export class Review extends Entity(WithTimestamps, WithTotalCount('nullable')) {
  @Property(() => String)
  bookTitle!: string;

  @Property(() => Int)
  rating!: number;

  @Property(() => String)
  comment!: string;
}

/**
 * Stream/feed connection without `totalCount`: `ActivityEvent.Connection` omits `totalCount` entirely.
 */
export class ActivityEvent extends Entity(WithTimestamps, WithTotalCount(false)) {
  @Property(() => String)
  kind!: string;

  @Property(() => String)
  summary!: string;
}

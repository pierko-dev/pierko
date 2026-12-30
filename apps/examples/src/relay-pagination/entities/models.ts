import { Entity, Property, WithTimestamps, WithTotalCount } from 'pierko';
import { Int } from 'type-graphql';

/**
 * Default Relay connection behavior: actions returning `Book` with `WithConnection()`
 * expose a required `totalCount: Int!`.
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
 * Uses `WithTotalCount('nullable')` so actions returning `Review` with `WithConnection()`
 * expose a nullable `totalCount: Int` by default (can be omitted / null).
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
 * Uses `WithTotalCount(false)` for stream/feed data so actions returning `ActivityEvent`
 * with `WithConnection()` omit `totalCount` by default.
 */
export class ActivityEvent extends Entity(WithTimestamps, WithTotalCount(false)) {
  @Property(() => String)
  kind!: string;

  @Property(() => String)
  summary!: string;
}

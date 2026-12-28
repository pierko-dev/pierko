import { Entity, Property, WithTimestamps } from 'pierko';

/**
 * Lives under `entities/analytics/`, so Pierko automatically assigns it to the
 * `analytics` additional DataSource (`data/analytics.sqlite`).
 */
export class PageView extends Entity(WithTimestamps) {
  @Property(() => String)
  postId!: string;

  @Property(() => String)
  path!: string;

  @Property(() => String, { nullable: true })
  referrer?: string | null;
}

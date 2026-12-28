import { Entity, Property, WithTimestamps } from 'pierko';

import { EventMetadata } from '../objects/event-metadata.js';

/**
 * Showcases MySQL (`mysql2`) driver column mapping + `defaultColumnTypes` override:
 * - `Date` / `WithTimestamps` -> `datetime`
 * - `EventMetadata` (`PierkoObject`) -> native MySQL `json`
 * - `[String]` -> overridden to `simple-array` via `db.defaultColumnTypes.array`
 */
export class Event extends Entity(WithTimestamps) {
  @Property(() => String)
  title!: string;

  @Property(() => Date)
  startsAt!: Date;

  @Property(() => [String], { defaultValue: [] })
  tags!: Array<string>;

  @Property(() => EventMetadata, { nullable: true })
  metadata?: EventMetadata | null;
}

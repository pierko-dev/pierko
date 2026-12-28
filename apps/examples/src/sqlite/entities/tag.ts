import { Entity, Property, WithTimestamps } from 'pierko';

export class Tag extends Entity(WithTimestamps) {
  @Property(() => String, { column: { unique: true } })
  slug!: string;

  @Property(() => String)
  label!: string;
}

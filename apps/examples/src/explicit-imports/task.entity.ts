import { Entity, Property, WithTimestamps } from 'pierko';

export class Task extends Entity(WithTimestamps) {
  @Property(() => String)
  title!: string;

  @Property(() => Boolean, { defaultValue: false })
  done!: boolean;

  @Property(() => Boolean, { defaultValue: false })
  archived!: boolean;
}

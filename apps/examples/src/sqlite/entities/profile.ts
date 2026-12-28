import { Entity, Property, WithTimestamps } from 'pierko';

export class Profile extends Entity(WithTimestamps) {
  @Property(() => String)
  bio!: string;

  @Property(() => String, { nullable: true })
  website?: string | null;
}

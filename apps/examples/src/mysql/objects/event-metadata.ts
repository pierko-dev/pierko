import { PierkoObject, Property } from 'pierko';
import { Int } from 'type-graphql';

export class EventMetadata extends PierkoObject {
  @Property(() => String)
  location!: string;

  @Property(() => String)
  organizer!: string;

  @Property(() => Int, { defaultValue: 100 })
  capacity!: number;
}

import { PierkoObject, Property } from 'pierko';

export class Address extends PierkoObject {
  @Property(() => String)
  city!: string;

  @Property(() => String)
  country!: string;

  @Property(() => String, { nullable: true })
  postalCode?: string | null;
}

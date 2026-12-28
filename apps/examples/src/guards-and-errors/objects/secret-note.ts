import { PierkoObject, Property } from 'pierko';

export class SecretNote extends PierkoObject {
  @Property(() => String)
  id!: string;

  @Property(() => String)
  title!: string;

  @Property(() => String)
  content!: string;
}

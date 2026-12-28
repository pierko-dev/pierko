import { PierkoObject, Property } from 'pierko';

export class HealthStatus extends PierkoObject {
  @Property(() => Boolean)
  ok!: boolean;

  @Property(() => Number)
  userCount!: number;
}

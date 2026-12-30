import { PierkoObject, Property } from 'pierko';
import { Int } from 'type-graphql';

export class HealthStatus extends PierkoObject {
  @Property(() => Boolean)
  ok!: boolean;

  @Property(() => Int)
  userCount!: number;
}

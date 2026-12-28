import { PierkoObject, Property } from 'pierko';
import { Int } from 'type-graphql';

export class ProductSpec extends PierkoObject {
  @Property(() => Int)
  weightGrams!: number;

  @Property(() => String)
  dimensions!: string;

  @Property(() => Int, { defaultValue: 12 })
  warrantyMonths!: number;
}

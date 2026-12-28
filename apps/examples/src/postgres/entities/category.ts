import { Entity, Property, WithTimestamps } from 'pierko';

import { Product } from './product.js';

export class Category extends Entity(WithTimestamps) {
  @Property(() => String, { column: { unique: true } })
  slug!: string;

  @Property(() => String)
  name!: string;

  @Property(() => [Product], {
    relation: { type: 'one-to-many', inverseSide: (product: Product) => product.category },
  })
  products!: Array<Product>;
}

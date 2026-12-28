import { Entity, Property, WithTimestamps, WithVersion } from 'pierko';
import { Int } from 'type-graphql';

import { ProductSpec } from '../objects/product-spec.js';

import { Category } from './category.js';

/**
 * Showcases PostgreSQL driver-aware column defaults:
 * - `Date` / `WithTimestamps` -> `timestamptz`
 * - `[String]` -> native PG array (`varchar[]`)
 * - `ProductSpec` (`PierkoObject`) -> `jsonb`
 */
export class Product extends Entity(WithTimestamps, WithVersion) {
  @Property(() => String, { column: { unique: true } })
  sku!: string;

  @Property(() => String)
  name!: string;

  @Property(() => Int)
  priceCents!: number;

  @Property(() => [String], { defaultValue: [] })
  labels!: Array<string>;

  @Property(() => Date)
  releasedAt!: Date;

  @Property(() => ProductSpec, { nullable: true })
  specs?: ProductSpec | null;

  @Property(() => Category, {
    nullable: true,
    relation: { type: 'many-to-one', inverseSide: (category: Category) => category.products, options: { eager: true } },
  })
  category?: Category | null;
}

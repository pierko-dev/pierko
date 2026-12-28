import { Action, NotFoundError, Property, WithStatusCode } from 'pierko';
import { Int } from 'type-graphql';

import { Category } from '../../entities/category.js';
import { Product } from '../../entities/product.js';
import { ProductSpec } from '../../objects/product-spec.js';

export class ListProductsAction extends Action.Returning(() => [Product]) {
  handle() {
    return Product.find({ order: { createdAt: 'DESC' } });
  }
}

export class GetProductAction extends Action.Returning(() => Product) {
  @Property(() => String)
  id!: string;

  async handle() {
    const product = await Product.findOneBy({ id: this.id });

    if (!product) {
      throw new NotFoundError(`Product "${this.id}" not found`);
    }

    return product;
  }
}

export class CreateProductAction extends Action.Returning(() => Product, WithStatusCode(201)) {
  @Property(() => String)
  sku!: string;

  @Property(() => String)
  name!: string;

  @Property(() => Int)
  priceCents!: number;

  @Property(() => [String], { defaultValue: [] })
  labels!: Array<string>;

  @Property(() => ProductSpec, { nullable: true })
  specs?: ProductSpec | null;

  @Property(() => String, { nullable: true })
  categorySlug?: string | null;

  async handle() {
    const category = this.categorySlug ? await Category.findOneBy({ slug: this.categorySlug }) : null;
    const product = Product.create({
      sku: this.sku,
      name: this.name,
      priceCents: this.priceCents,
      labels: this.labels,
      releasedAt: new Date(),
      specs: this.specs ? ProductSpec.create(this.specs) : null,
      category,
    });

    return product.save();
  }
}

export class ListCategoriesAction extends Action.Returning(() => [Category]) {
  handle() {
    return Category.find({ relations: { products: true }, order: { name: 'ASC' } });
  }
}

export class CreateCategoryAction extends Action.Returning(() => Category, WithStatusCode(201)) {
  @Property(() => String)
  slug!: string;

  @Property(() => String)
  name!: string;

  handle() {
    return Category.create({ slug: this.slug, name: this.name }).save();
  }
}

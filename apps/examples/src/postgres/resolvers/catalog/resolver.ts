import { Resolver } from 'pierko';

import { Category } from '../../entities/category.js';
import { Product } from '../../entities/product.js';

import {
  CreateCategoryAction,
  CreateProductAction,
  GetProductAction,
  ListCategoriesAction,
  ListProductsAction,
} from './actions.js';

export class ProductResolver extends Resolver(() => Product) {
  listProducts = ListProductsAction;
  getProduct = GetProductAction;
  createProduct = CreateProductAction;
}

export class CategoryResolver extends Resolver(() => Category) {
  listCategories = ListCategoriesAction;
  createCategory = CreateCategoryAction;
}

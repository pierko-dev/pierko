import 'reflect-metadata';
import { getMetadataStorage as getGraphqlMetadataStorage } from 'type-graphql';
import { getMetadataArgsStorage } from 'typeorm';
import { describe, expect, expectTypeOf, it, vi } from 'vitest';

import { PierkoObject } from '../object/index.ts';
import { getPrototypeChain } from '../utils/index.ts';

import { BaseEntity, Entity, isPierkoEntity } from './entity.ts';
import { Property } from './property.ts';
import { WithSoftDelete, WithTimestamps, WithVersion } from './traits/index.ts';

describe('Entity factory and BaseEntity', () => {
  it('creates an entity base extending BaseEntity with Connection exposed and isPierkoEntity recognition', () => {
    class Article extends Entity() {
      @Property(() => String)
      title!: string;
    }

    const article = new Article();

    expect(article).toBeInstanceOf(BaseEntity);
    expect('Connection' in Article).toBe(true);
    expect(isPierkoEntity(Article)).toBe(true);
    expect(isPierkoEntity(BaseEntity)).toBe(true);

    expect(isPierkoEntity(PierkoObject)).toBe(false);
    expect(isPierkoEntity(class Plain {})).toBe(false);
    expect(isPierkoEntity(article)).toBe(false);
    expect(isPierkoEntity(null)).toBe(false);
  });

  it('composes multiple entity traits cleanly while preserving inherited types and columns', async () => {
    class SoftItem extends Entity(WithTimestamps, WithSoftDelete, WithVersion) {
      @Property(() => String)
      label!: string;
    }

    const item = new SoftItem();
    expectTypeOf(item.createdAt).toEqualTypeOf<Date>();
    expectTypeOf(item.updatedAt).toEqualTypeOf<Date>();
    expectTypeOf(item.deletedAt).toEqualTypeOf<Date>();
    expectTypeOf(item.version).toEqualTypeOf<number>();
    expectTypeOf(item.delete).toBeFunction();

    const softRemoveSpy = vi.spyOn(item, 'softRemove').mockResolvedValue(item);

    const removed = await item.delete();
    expect(softRemoveSpy).toHaveBeenCalledOnce();
    expect(removed).toBe(item);

    const protoChain = getPrototypeChain(SoftItem);

    const entityColumns = getMetadataArgsStorage().columns.filter((col) =>
      protoChain.some((target) => target === col.target),
    );
    expect(entityColumns.find((col) => col.propertyName === 'createdAt')?.mode).toBe('createDate');
    expect(entityColumns.find((col) => col.propertyName === 'updatedAt')?.mode).toBe('updateDate');
    expect(entityColumns.find((col) => col.propertyName === 'deletedAt')?.mode).toBe('deleteDate');
    expect(entityColumns.find((col) => col.propertyName === 'version')?.mode).toBe('version');

    const entityGqlFields = getGraphqlMetadataStorage().fields.filter((field) => protoChain.includes(field.target));
    expect(entityGqlFields.some((field) => field.name === 'id')).toBe(false);
    expect(entityGqlFields.some((field) => field.name === 'createdAt')).toBe(true);
    expect(entityGqlFields.some((field) => field.name === 'updatedAt')).toBe(true);
    expect(entityGqlFields.some((field) => field.name === 'version')).toBe(true);
  });
});

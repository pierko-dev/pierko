import 'reflect-metadata';
import { getMetadataArgsStorage } from 'typeorm';
import { describe, expect, expectTypeOf, it, vi } from 'vitest';

import { Action } from '../../action/index.ts';
import { Resolver } from '../../resolver/index.ts';
import { getPrototypeChain } from '../../utils/index.ts';
import { Entity } from '../entity.ts';
import { Property } from '../property.ts';

import { WithSoftDelete } from './soft-delete.ts';

describe('WithSoftDelete', () => {
  it('adds a TypeORM @DeleteDateColumn and a delete() helper delegating to softRemove()', async () => {
    class SoftItem extends Entity(WithSoftDelete) {
      @Property(() => String)
      label!: string;
    }

    const item = new SoftItem();
    expectTypeOf(item.deletedAt).toEqualTypeOf<Date>();
    expectTypeOf(item.delete).toBeFunction();

    const softRemoveSpy = vi.spyOn(item, 'softRemove').mockResolvedValue(item);
    const removed = await item.delete();
    expectTypeOf(removed).toEqualTypeOf<SoftItem>();

    expect(softRemoveSpy).toHaveBeenCalledOnce();
    expect(removed).toBe(item);

    const protoChain = getPrototypeChain(SoftItem);

    const deleteColumn = getMetadataArgsStorage().columns.find(
      (col) => protoChain.some((target) => target === col.target) && col.propertyName === 'deletedAt',
    );
    expect(deleteColumn?.mode).toBe('deleteDate');
  });

  it('is restricted to Entity targets at compile time', () => {
    // @ts-expect-error WithSoftDelete is an Entity-only trait
    const _badAction = () => Action(WithSoftDelete);

    // @ts-expect-error WithSoftDelete is an Entity-only trait
    const _badResolver = () => Resolver(WithSoftDelete);

    expect(typeof _badAction).toBe('function');
    expect(typeof _badResolver).toBe('function');
  });
});

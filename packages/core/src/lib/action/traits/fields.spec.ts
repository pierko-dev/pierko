import 'reflect-metadata';
import { ID, Int } from 'type-graphql';
import { describe, expect, expectTypeOf, it } from 'vitest';

import { Entity, Property, WithSoftDelete, WithTimestamps, WithVersion } from '../../entity/index.ts';
import { PierkoObject } from '../../object/index.ts';
import { Action, getActionProperties } from '../action.ts';
import { hydrateAction } from '../hydrate.ts';

import { WithFields } from './fields.ts';

class UserAddress extends PierkoObject {
  @Property(() => String)
  city!: string;
}

class ProfileEntity extends Entity(WithTimestamps, WithSoftDelete, WithVersion) {
  @Property(() => String)
  name!: string;

  @Property(() => Int, { defaultValue: 18 })
  age!: number;

  @Property(() => Date)
  joinedAt!: Date;

  @Property(() => UserAddress, { nullable: true })
  address?: UserAddress | null;
}

describe('WithFields', () => {
  it('derives typed create fields from an Entity, preserving defaults and stripping system fields', () => {
    class CreateProfileAction extends Action.Returning(
      () => ProfileEntity,
      WithFields(ProfileEntity, { omit: ['joinedAt'] }),
    ) {
      handle() {
        expectTypeOf(this.name).toEqualTypeOf<string>();
        expectTypeOf(this.age).toEqualTypeOf<number>();
        expectTypeOf(this.address).toEqualTypeOf<UserAddress | null | undefined>();

        return Object.assign(new ProfileEntity(), {
          id: 'p-1',
          name: this.name,
          age: this.age,
          joinedAt: new Date(),
          address: this.address ?? null,
        });
      }
    }

    expect(getActionProperties(CreateProfileAction).map(({ name }) => name)).toEqual(['name', 'age', 'address']);

    const hydrated = hydrateAction(CreateProfileAction, { name: 'Ada', address: { city: 'London' } });
    expect(hydrated.name).toBe('Ada');
    expect(hydrated.age).toBe(18);
    expect(hydrated.address).toBeInstanceOf(UserAddress);
    expect(hydrated.address?.city).toBe('London');
  });

  it('auto-includes required id (ID!) and makes derived fields optional without defaults when partial: true', () => {
    class UpdateProfileAction extends Action.Returning(
      () => ProfileEntity,
      WithFields(ProfileEntity, { omit: ['joinedAt'], partial: true }),
    ) {
      handle() {
        expectTypeOf(this.id).toEqualTypeOf<string>();
        expectTypeOf(this.name).toEqualTypeOf<string | null | undefined>();
        expectTypeOf(this.age).toEqualTypeOf<number | null | undefined>();

        return Object.assign(new ProfileEntity(), { id: this.id, name: this.name ?? 'unchanged' });
      }
    }

    const props = getActionProperties(UpdateProfileAction);
    expect(props.map(({ name }) => name)).toEqual(['id', 'name', 'age', 'address']);
    expect(props[0].type()).toBe(ID);
    expect(props[0].nullable).toBe(false);
    expect(props.find(({ name }) => name === 'age')?.defaultValue).toBeUndefined();

    const hydrated = hydrateAction(UpdateProfileAction, { id: 'p-1', name: 'Grace' });
    expect(hydrated.id).toBe('p-1');
    expect(hydrated.name).toBe('Grace');
    expect(hydrated.age).toBeUndefined();
    expect(() => hydrateAction(UpdateProfileAction, { name: 'Missing ID' })).toThrow('Missing required field "id"');
  });

  it('supports pick, id: false, PierkoObject sources, and subclass @Property overrides', () => {
    class PatchNameAction extends Action(
      WithFields(ProfileEntity, { pick: ['name'], partial: true, id: false }),
    ) {
      @Property(() => String, { defaultValue: 'Anonymous' })
      override name!: string;

      handle() {
        // noop
      }
    }

    class AddressAction extends Action(WithFields(UserAddress)) {
      handle() {
        expectTypeOf(this.city).toEqualTypeOf<string>();
      }
    }

    const patchInstance = hydrateAction(PatchNameAction, {});
    expect(patchInstance.name).toBe('Anonymous');

    const addressInstance = hydrateAction(AddressAction, { city: 'Prague' });
    expect(addressInstance.city).toBe('Prague');
  });
});

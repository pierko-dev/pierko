import 'reflect-metadata';
import { getMetadataStorage, Int } from 'type-graphql';
import { describe, expect, expectTypeOf, it } from 'vitest';

import { Action } from '../action/index.ts';
import { Entity, getProperties, Property, WithSoftDelete, WithTimestamps, WithVersion } from '../entity/index.ts';
import { PierkoObject } from '../object/index.ts';

import { isPierkoInput, PierkoInput } from './input.ts';

class FilterInput extends PierkoInput {
  @Property(() => String, { nullable: true })
  search?: string | null;
}

class ExtendedFilterInput extends FilterInput {
  @Property(() => Int, { nullable: true })
  limit?: number | null;
}

class SampleAddress extends PierkoObject {
  @Property(() => String)
  city!: string;

  @Property(() => String, { nullable: true })
  postalCode?: string | null;
}

class SampleUser extends Entity(WithTimestamps, WithSoftDelete, WithVersion) {
  @Property(() => String)
  name!: string;

  @Property(() => Int, { defaultValue: 0 })
  age!: number;

  @Property(() => SampleAddress, { nullable: true })
  address?: SampleAddress | null;
}

describe('PierkoInput', () => {
  it('instantiates subclasses via create() and identifies them with isPierkoInput()', () => {
    const filter = FilterInput.create({ search: 'ada' });

    expect(filter).toBeInstanceOf(FilterInput);
    expect(filter).toBeInstanceOf(PierkoInput);
    expect(filter.search).toBe('ada');

    expect(isPierkoInput(PierkoInput)).toBe(true);
    expect(isPierkoInput(FilterInput)).toBe(true);
    expect(isPierkoInput(ExtendedFilterInput)).toBe(true);

    expect(isPierkoInput(PierkoObject)).toBe(false);
    expect(isPierkoInput(SampleAddress)).toBe(false);
    expect(isPierkoInput(SampleUser)).toBe(false);
    expect(isPierkoInput(filter)).toBe(false);
    expect(isPierkoInput(null)).toBe(false);
  });

  it('registers @Property fields on TypeGraphQL metadata without allowing PierkoInput as an Action return type', () => {
    const fieldNames = getMetadataStorage()
      .fields.filter(({ target }) => target === FilterInput)
      .map(({ name }) => name);

    expect(fieldNames).toEqual(['search']);

    // Compile-time safety: PierkoInput cannot be passed to Action.Returning(...)
    // @ts-expect-error PierkoInput is an input type, not an output return type
    void (() => Action.Returning(() => FilterInput));
  });

  it('derives reusable PierkoInput classes from Entities, PierkoObjects, and PierkoInputs via PierkoInput.from()', () => {
    class AddressPayload extends PierkoInput.from(SampleAddress) {}
    class CreateSampleUserInput extends PierkoInput.from(SampleUser, { omit: ['address'] }) {}
    class UpdateSampleUserInput extends PierkoInput.from(SampleUser, { partial: true }) {}

    expect(isPierkoInput(AddressPayload)).toBe(true);
    expect(getProperties(AddressPayload).map(({ name }) => name)).toEqual(['city', 'postalCode']);

    const createProps = getProperties(CreateSampleUserInput);
    expect(createProps.map(({ name }) => name)).toEqual(['name', 'age']);
    expect(createProps.find(({ name }) => name === 'age')?.defaultValue).toBe(0);

    const updateProps = getProperties(UpdateSampleUserInput);
    expect(updateProps.map(({ name }) => name)).toEqual(['id', 'name', 'age', 'address']);
    expect(updateProps.find(({ name }) => name === 'id')?.nullable).toBe(false);
    expect(updateProps.find(({ name }) => name === 'age')?.nullable).toBe(true);
    expect(updateProps.find(({ name }) => name === 'age')?.defaultValue).toBeUndefined();

    const created = CreateSampleUserInput.create({ name: 'Ada', age: 30 });
    expectTypeOf(created.name).toEqualTypeOf<string>();
    expectTypeOf(created.age).toEqualTypeOf<number>();

    const updated = UpdateSampleUserInput.create({ id: 'u-1', name: 'Ada' });
    expectTypeOf(updated.id).toEqualTypeOf<string>();
    expectTypeOf(updated.name).toEqualTypeOf<string | null | undefined>();
    expectTypeOf(updated.age).toEqualTypeOf<number | null | undefined>();
  });
});

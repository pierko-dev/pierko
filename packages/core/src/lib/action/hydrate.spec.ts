import 'reflect-metadata';
import { Float, ID, Int } from 'type-graphql';
import { describe, expect, it } from 'vitest';

import { Entity, getProperties, getPropertyNames, Property } from '../entity/index.ts';
import { BadRequestError } from '../errors.ts';
import { PierkoObject } from '../object/index.ts';

import { Action, hydrateAction } from './index.ts';

class AddressInput extends PierkoObject {
  @Property(() => String)
  city!: string;

  @Property(() => Number)
  zip!: number;
}

class UnstructuredDto extends PierkoObject {
  arbitrary?: string;
}

class SampleEntity extends Entity() {
  @Property(() => String)
  title!: string;
}

describe('@Property unified reflection', () => {
  it('collects metadata for Entities, PierkoObjects, and Actions including inherited fields', () => {
    class BaseSearchAction extends Action() {
      @Property(() => String)
      query!: string;

      handle() {
        // noop
      }
    }

    class PaginatedSearchAction extends BaseSearchAction {
      @Property(() => Int, { defaultValue: 20 })
      limit!: number;
    }

    expect(getPropertyNames(SampleEntity)).toEqual(['title']);
    expect(getPropertyNames(AddressInput)).toEqual(['city', 'zip']);
    expect(getPropertyNames(PaginatedSearchAction)).toEqual(['query', 'limit']);

    const props = getProperties(PaginatedSearchAction);
    expect(props[1]).toMatchObject({ name: 'limit', defaultValue: 20, nullable: false });
  });
});

describe('hydrateAction', () => {
  it('coerces primitives, dates, arrays, Int/Float/ID scalars, and nested PierkoObject inputs', () => {
    class CreateProfileAction extends Action() {
      @Property(() => String)
      name!: string;

      @Property(() => Number)
      age!: number;

      @Property(() => Boolean)
      active!: boolean;

      @Property(() => Date)
      joinedAt!: Date;

      @Property(() => [String])
      tags!: Array<string>;

      @Property(() => Int, { defaultValue: 1 })
      tier!: number;

      @Property(() => Float)
      rating!: number;

      @Property(() => ID)
      externalId!: string;

      @Property(() => String, { nullable: true })
      bio?: string | null;

      @Property(() => AddressInput)
      address!: AddressInput;

      handle() {
        // noop
      }
    }

    const hydrated = hydrateAction(CreateProfileAction, {
      name: 'Pat',
      age: '32',
      active: 'true',
      joinedAt: '2026-01-15T10:00:00.000Z',
      tags: 'typescript',
      rating: '4.75',
      externalId: 9001,
      address: { city: 'Bratislava', zip: '81101' },
    });

    expect(hydrated.name).toBe('Pat');
    expect(hydrated.age).toBe(32);
    expect(hydrated.active).toBe(true);
    expect(hydrated.joinedAt).toBeInstanceOf(Date);
    expect(hydrated.joinedAt.toISOString()).toBe('2026-01-15T10:00:00.000Z');
    expect(hydrated.tags).toEqual(['typescript']);
    expect(hydrated.tier).toBe(1);
    expect(hydrated.rating).toBe(4.75);
    expect(hydrated.externalId).toBe('9001');
    expect(hydrated.bio).toBeUndefined();
    expect(hydrated.address).toBeInstanceOf(AddressInput);
    expect(hydrated.address.city).toBe('Bratislava');
    expect(hydrated.address.zip).toBe(81101);
  });

  it('coerces boolean 1/0/false, Date instances & timestamps, empty PierkoObjects, and unknown custom types', () => {
    const CustomScalar = { name: 'CustomOpaque' };

    class CoercionEdgeAction extends Action() {
      @Property(() => Boolean)
      boolFromOne!: boolean;

      @Property(() => Boolean)
      boolFromZero!: boolean;

      @Property(() => Boolean)
      boolFromFalse!: boolean;

      @Property(() => Date)
      dateInstance!: Date;

      @Property(() => Date)
      dateTimestamp!: Date;

      @Property(() => UnstructuredDto)
      rawDto!: UnstructuredDto;

      @Property(() => CustomScalar)
      opaque!: unknown;

      handle() {
        // noop
      }
    }

    const existingDate = new Date('2026-06-01T00:00:00.000Z');
    const hydrated = hydrateAction(CoercionEdgeAction, {
      boolFromOne: '1',
      boolFromZero: '0',
      boolFromFalse: 'FALSE',
      dateInstance: existingDate,
      dateTimestamp: 0,
      rawDto: { arbitrary: 'value' },
      opaque: { custom: true },
    });

    expect(hydrated.boolFromOne).toBe(true);
    expect(hydrated.boolFromZero).toBe(false);
    expect(hydrated.boolFromFalse).toBe(false);
    expect(hydrated.dateInstance).toBe(existingDate);
    expect(hydrated.dateTimestamp.toISOString()).toBe('1970-01-01T00:00:00.000Z');
    expect(hydrated.rawDto).toBeInstanceOf(UnstructuredDto);
    expect(hydrated.rawDto.arbitrary).toBe('value');
    expect(hydrated.opaque).toEqual({ custom: true });
  });

  it('respects class-field initializers and nullable fields', () => {
    class FilterAction extends Action() {
      @Property(() => Boolean)
      includeArchived = false;

      @Property(() => String, { nullable: true })
      search?: string | null;

      handle() {
        // noop
      }
    }

    const hydrated = hydrateAction(FilterAction, { search: null });
    expect(hydrated.includeArchived).toBe(false);
    expect(hydrated.search).toBeNull();
  });

  it('throws BadRequestError with all structured details across missing, null, nested, array, date, and invalid fields', () => {
    class StrictAction extends Action() {
      @Property(() => String)
      id!: string;

      @Property(() => String)
      notNull!: string;

      @Property(() => String)
      badStr!: string;

      @Property(() => String)
      boolAsStr!: string;

      @Property(() => Number)
      count!: number;

      @Property(() => Int)
      page!: number;

      @Property(() => Boolean)
      flag!: boolean;

      @Property(() => Date)
      when!: Date;

      @Property(() => [Number])
      scores!: Array<number>;

      @Property(() => AddressInput)
      address!: AddressInput;

      @Property(() => AddressInput)
      badAddressType!: AddressInput;

      handle() {
        // noop
      }
    }

    let caught: unknown;
    try {
      hydrateAction(StrictAction, {
        notNull: null,
        badStr: { nope: true },
        boolAsStr: false,
        count: 'not-a-number',
        page: '1.5',
        flag: 'maybe',
        when: 'not-a-date',
        scores: ['10', 'oops', 'nope'],
        address: { zip: 'invalid' },
        badAddressType: 'not-an-object',
      });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(BadRequestError);
    const httpError = caught as BadRequestError;
    expect(httpError.statusCode).toBe(400);
    expect(httpError.code).toBe('VALIDATION_ERROR');
    expect(httpError.details).toEqual([
      { field: 'id', message: 'Missing required field "id".' },
      { field: 'notNull', message: 'Field "notNull" cannot be null.' },
      { field: 'badStr', message: 'Expected string for "badStr".' },
      { field: 'boolAsStr', message: 'Expected string for "boolAsStr".' },
      { field: 'count', message: 'Expected number for "count".' },
      { field: 'page', message: 'Expected integer for "page".' },
      { field: 'flag', message: 'Expected boolean for "flag".' },
      { field: 'when', message: 'Expected valid Date for "when".' },
      { field: 'scores[1]', message: 'Expected number for "scores[1]".' },
      { field: 'scores[2]', message: 'Expected number for "scores[2]".' },
      { field: 'address.city', message: 'Missing required field "address.city".' },
      { field: 'address.zip', message: 'Expected number for "address.zip".' },
      { field: 'badAddressType', message: 'Expected object for "badAddressType".' },
    ]);
  });
});

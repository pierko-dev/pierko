import { describe, expect, it } from 'vitest';

import { Entity } from '../entity/index.ts';

import { isPierkoObject, PierkoObject } from './object.ts';

class HealthDto extends PierkoObject {
  ok = true;
  message?: string;
}

class DetailedHealthDto extends HealthDto {
  uptime = 0;
}

class SampleEntity extends Entity() {}

class PlainClass {
  value = 1;
}

describe('PierkoObject', () => {
  it('instantiates subclasses and assigns partial properties via create()', () => {
    const instance = HealthDto.create({ ok: false, message: 'degraded' });

    expect(instance).toBeInstanceOf(HealthDto);
    expect(instance).toBeInstanceOf(PierkoObject);
    expect(instance.ok).toBe(false);
    expect(instance.message).toBe('degraded');
  });

  it('preserves default property initializers when create() is called with no or partial data', () => {
    const empty = HealthDto.create();
    expect(empty).toBeInstanceOf(HealthDto);
    expect(empty.ok).toBe(true);
    expect(empty.message).toBeUndefined();

    const child = DetailedHealthDto.create({ uptime: 42 });
    expect(child).toBeInstanceOf(DetailedHealthDto);
    expect(child).toBeInstanceOf(HealthDto);
    expect(child.ok).toBe(true);
    expect(child.uptime).toBe(42);
  });

  it('identifies PierkoObject constructors with isPierkoObject()', () => {
    expect(isPierkoObject(PierkoObject)).toBe(true);
    expect(isPierkoObject(HealthDto)).toBe(true);
    expect(isPierkoObject(DetailedHealthDto)).toBe(true);

    expect(isPierkoObject(SampleEntity)).toBe(false);
    expect(isPierkoObject(PlainClass)).toBe(false);
    expect(isPierkoObject(HealthDto.create())).toBe(false);
    expect(isPierkoObject({})).toBe(false);
    expect(isPierkoObject(null)).toBe(false);
    expect(isPierkoObject(undefined)).toBe(false);
    expect(isPierkoObject('HealthDto')).toBe(false);
  });
});

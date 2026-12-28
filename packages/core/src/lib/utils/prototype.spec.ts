import { describe, expect, it } from 'vitest';

import { getPrototypeChain } from './prototype.ts';

describe('getPrototypeChain', () => {
  it('returns an empty array for null, Object.prototype, and Function.prototype', () => {
    expect(getPrototypeChain(null)).toEqual([]);
    expect(getPrototypeChain(Object.prototype)).toEqual([]);
    expect(getPrototypeChain(Function.prototype)).toEqual([]);
  });

  it('returns class constructors from most derived to base', () => {
    class GrandParent {}
    class Parent extends GrandParent {}
    class Child extends Parent {}

    expect(getPrototypeChain(Child)).toEqual([Child, Parent, GrandParent]);
    expect(getPrototypeChain(GrandParent)).toEqual([GrandParent]);
  });

  it('returns plain objects and their prototypes excluding Object.prototype', () => {
    const base = { a: 1 };
    const derived = Object.create(base);

    expect(getPrototypeChain(derived)).toEqual([derived, base]);
    expect(getPrototypeChain(Object.create(null))).toHaveLength(1);
  });
});

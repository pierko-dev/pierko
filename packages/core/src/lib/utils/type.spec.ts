import { describe, expect, it } from 'vitest';

import { unwrapArrayType } from './type.ts';

describe('unwrapArrayType', () => {
  it('returns the first element for array type references and leaves non-array values untouched', () => {
    class Sample {}

    expect(unwrapArrayType([Sample])).toBe(Sample);
    expect(unwrapArrayType([String])).toBe(String);
    expect(unwrapArrayType(Sample)).toBe(Sample);
    expect(unwrapArrayType(String)).toBe(String);
  });
});

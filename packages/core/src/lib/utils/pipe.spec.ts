import { describe, expect, it } from 'vitest';

import { pipe } from './pipe.ts';

describe('pipe', () => {
  it('returns the seed unchanged when given no functions', () => {
    expect(pipe(42)).toBe(42);
    const seed = { a: 1 };
    expect(pipe(seed)).toBe(seed);
  });

  it('applies functions left-to-right across changing types', () => {
    const result = pipe(
      3,
      (n: number) => n * 2,
      (n: number) => n + 1,
      (n: number) => `value:${n}`,
    );

    expect(result).toBe('value:7');
  });

  it('composes class mixins cleanly', () => {
    // oxlint-disable-next-line typescript/no-explicit-any
    type Ctor<T = object> = new (...args: Array<any>) => T;

    class Base {
      base = true;
    }

    const withA = (Target: Ctor<Base>) =>
      class extends Target {
        a = 'a';
      };

    const withB = (Target: Ctor<Base & { a: string }>) =>
      class extends Target {
        b = 'b';
      };

    const Composed = pipe(Base, withA, withB);
    const instance = new Composed();

    expect(instance).toBeInstanceOf(Base);
    expect(instance.base).toBe(true);
    expect(instance.a).toBe('a');
    expect(instance.b).toBe('b');
  });
});

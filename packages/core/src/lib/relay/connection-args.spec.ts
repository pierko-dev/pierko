import 'reflect-metadata';
import { getMetadataStorage, Int } from 'type-graphql';
import { describe, expect, it } from 'vitest';

import { ConnectionArgs } from './connection-args.ts';

describe('Relay ConnectionArgs', () => {
  it('registers ConnectionArgs as a GraphQL ArgsType with Int first/last and String cursors', () => {
    const storage = getMetadataStorage();

    expect(storage.argumentTypes.some((t) => t.target === ConnectionArgs)).toBe(true);

    const fields = storage.fields.filter((f) => f.target === ConnectionArgs);
    expect(fields.map((f) => f.name)).toEqual(['first', 'after', 'last', 'before']);
    expect(fields.find((f) => f.name === 'first')?.getType()).toBe(Int);
    expect(fields.find((f) => f.name === 'last')?.getType()).toBe(Int);
    expect(fields.find((f) => f.name === 'after')?.getType()).toBe(String);
    expect(fields.find((f) => f.name === 'before')?.getType()).toBe(String);
  });

  it('creates a ConnectionArgs instance copying only defined pagination keys via ConnectionArgs.create(...)', () => {
    const source = { first: 10, after: 'cursor-1', last: null, before: undefined, extra: 'ignored' };
    const args = ConnectionArgs.create(source);

    expect(args).toBeInstanceOf(ConnectionArgs);
    expect(args).toEqual({ first: 10, after: 'cursor-1' });
    expect(args.last).toBeUndefined();
    expect(args.before).toBeUndefined();
    expect('extra' in args).toBe(false);
    expect(ConnectionArgs.create()).toEqual({});
  });
});

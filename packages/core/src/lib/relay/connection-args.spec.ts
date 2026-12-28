import 'reflect-metadata';
import { getMetadataStorage } from 'type-graphql';
import { describe, expect, it } from 'vitest';

import { ConnectionArgs } from './connection-args.ts';

describe('Relay ConnectionArgs', () => {
  it('registers ConnectionArgs as a GraphQL ArgsType with Relay pagination fields', () => {
    const storage = getMetadataStorage();

    expect(storage.argumentTypes.some((t) => t.target === ConnectionArgs)).toBe(true);

    const fieldNames = storage.fields.filter((f) => f.target === ConnectionArgs).map((f) => f.name);
    expect(fieldNames).toEqual(expect.arrayContaining(['before', 'after', 'first', 'last']));
  });
});

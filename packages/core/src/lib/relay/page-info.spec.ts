import 'reflect-metadata';
import { getMetadataStorage } from 'type-graphql';
import { describe, expect, it } from 'vitest';

import { PageInfo } from './page-info.ts';

describe('Relay PageInfo', () => {
  it('registers PageInfo as a GraphQL ObjectType with cursor and navigation fields', () => {
    const storage = getMetadataStorage();

    expect(storage.objectTypes.some((t) => t.target === PageInfo)).toBe(true);

    const fieldNames = storage.fields.filter((f) => f.target === PageInfo).map((f) => f.name);
    expect(fieldNames).toEqual(expect.arrayContaining(['hasNextPage', 'hasPreviousPage', 'startCursor', 'endCursor']));
  });
});

import 'reflect-metadata';
import { getMetadataStorage } from 'type-graphql';
import { describe, expect, it } from 'vitest';

import { Node } from './node.ts';

describe('Relay Node', () => {
  it('registers Node as a GraphQL InterfaceType with an id field', () => {
    const storage = getMetadataStorage();

    expect(storage.interfaceTypes.some((t) => t.target === Node)).toBe(true);
    expect(storage.fields.some((f) => f.target === Node && f.name === 'id')).toBe(true);
  });
});

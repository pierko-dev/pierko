import 'reflect-metadata';
import { GraphQLError } from 'graphql';
import { describe, expect, it } from 'vitest';

import { fromGlobalId, toGlobalId } from './global-id.ts';

describe('Relay global ID helpers', () => {
  it('encodes and decodes global IDs cleanly', () => {
    const encoded = toGlobalId('User', '123');
    expect(encoded).toBeTypeOf('string');
    expect(encoded).not.toBe('123');

    expect(fromGlobalId(encoded)).toEqual({ type: 'User', id: '123' });
  });

  it('throws GraphQLError when encoding with empty type or id', () => {
    expect(() => toGlobalId('User', '')).toThrow(GraphQLError);
    expect(() => toGlobalId('User', '')).toThrow('Missing ID to encode');

    expect(() => toGlobalId('', '123')).toThrow(GraphQLError);
    expect(() => toGlobalId('', '123')).toThrow('Missing entity type to encode');
  });

  it('throws GraphQLError when decoding malformed or empty global IDs', () => {
    expect(() => fromGlobalId('')).toThrow(GraphQLError);
    expect(() => fromGlobalId('not-a-valid-global-id')).toThrow('Invalid ID provided');
    expect(() => fromGlobalId(Buffer.from('OnlyType:').toString('base64'))).toThrow('Invalid ID provided');
    expect(() => fromGlobalId(Buffer.from(':only-id').toString('base64'))).toThrow('Invalid ID provided');
  });
});

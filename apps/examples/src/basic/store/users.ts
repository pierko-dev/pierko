import { User } from '../entities/user.js';
import { Address } from '../objects/address.js';

/**
 * Simple in-memory store so the basic example runs with zero database setup.
 * See the `sqlite`, `postgres`, and `mysql` examples for TypeORM-backed persistence.
 */
export const users = new Map<string, User>([
  [
    '1',
    Object.assign(new User(), {
      id: '1',
      name: 'Ada Lovelace',
      age: 36,
      rating: 4.95,
      active: true,
      joinedAt: new Date('2025-01-15T09:00:00.000Z'),
      tags: ['founder', 'math'],
      bio: 'First computer programmer.',
      address: Address.create({ city: 'London', country: 'UK', postalCode: 'SW1A 1AA' }),
      version: 1,
      createdAt: new Date('2025-01-15T09:00:00.000Z'),
      updatedAt: new Date('2025-01-15T09:00:00.000Z'),
    }),
  ],
  [
    '2',
    Object.assign(new User(), {
      id: '2',
      name: 'Sam Rivera',
      age: 29,
      rating: 4.7,
      active: true,
      joinedAt: new Date('2025-06-01T12:30:00.000Z'),
      tags: ['typescript', 'graphql'],
      bio: null,
      address: Address.create({ city: 'Prague', country: 'CZ' }),
      version: 1,
      createdAt: new Date('2025-06-01T12:30:00.000Z'),
      updatedAt: new Date('2025-06-01T12:30:00.000Z'),
    }),
  ],
]);

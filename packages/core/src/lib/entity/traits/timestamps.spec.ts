import 'reflect-metadata';
import { getMetadataStorage as getGraphqlMetadataStorage } from 'type-graphql';
import { getMetadataArgsStorage } from 'typeorm';
import { describe, expect, expectTypeOf, it } from 'vitest';

import { Action } from '../../action/index.ts';
import { Resolver } from '../../resolver/index.ts';
import { getPrototypeChain } from '../../utils/index.ts';
import { Entity } from '../entity.ts';
import { Property } from '../property.ts';

import { WithTimestamps } from './timestamps.ts';

describe('WithTimestamps', () => {
  it('registers TypeORM createDate/updateDate columns and GraphQL Date fields', () => {
    class TimestampedPost extends Entity(WithTimestamps) {
      @Property(() => String)
      title!: string;
    }

    const post = new TimestampedPost();
    expectTypeOf(post.createdAt).toEqualTypeOf<Date>();
    expectTypeOf(post.updatedAt).toEqualTypeOf<Date>();

    const protoChain = getPrototypeChain(TimestampedPost);

    const entityColumns = getMetadataArgsStorage().columns.filter((col) =>
      protoChain.some((target) => target === col.target),
    );
    expect(entityColumns.find((col) => col.propertyName === 'createdAt')?.mode).toBe('createDate');
    expect(entityColumns.find((col) => col.propertyName === 'updatedAt')?.mode).toBe('updateDate');

    const entityGqlFields = getGraphqlMetadataStorage().fields.filter((field) => protoChain.includes(field.target));
    expect(entityGqlFields.some((field) => field.name === 'createdAt')).toBe(true);
    expect(entityGqlFields.some((field) => field.name === 'updatedAt')).toBe(true);
  });

  it('is restricted to Entity targets at compile time', () => {
    // @ts-expect-error WithTimestamps is an Entity-only trait
    const _badAction = () => Action(WithTimestamps);

    // @ts-expect-error WithTimestamps is an Entity-only trait
    const _badResolver = () => Resolver(WithTimestamps);

    expect(typeof _badAction).toBe('function');
    expect(typeof _badResolver).toBe('function');
  });
});

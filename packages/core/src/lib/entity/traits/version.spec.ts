import 'reflect-metadata';
import { getMetadataStorage as getGraphqlMetadataStorage } from 'type-graphql';
import { getMetadataArgsStorage } from 'typeorm';
import { describe, expect, expectTypeOf, it } from 'vitest';

import { Action } from '../../action/index.ts';
import { Resolver } from '../../resolver/index.ts';
import { getPrototypeChain } from '../../utils/index.ts';
import { Entity } from '../entity.ts';
import { Property } from '../property.ts';

import { WithVersion } from './version.ts';

describe('WithVersion', () => {
  it('adds TypeORM @VersionColumn and GraphQL Int field', () => {
    class CatalogItem extends Entity(WithVersion) {
      @Property(() => String)
      name!: string;
    }

    const item = new CatalogItem();
    expectTypeOf(item.version).toEqualTypeOf<number>();

    const protoChain = getPrototypeChain(CatalogItem);

    const versionColumn = getMetadataArgsStorage().columns.find(
      (col) => protoChain.some((target) => target === col.target) && col.propertyName === 'version',
    );
    expect(versionColumn?.mode).toBe('version');

    const gqlField = getGraphqlMetadataStorage().fields.find(
      (field) => protoChain.includes(field.target) && field.name === 'version',
    );
    expect(gqlField).toBeDefined();
  });

  it('is restricted to Entity targets at compile time', () => {
    // @ts-expect-error WithVersion is an Entity-only trait
    const _badAction = () => Action(WithVersion);

    // @ts-expect-error WithVersion is an Entity-only trait
    const _badResolver = () => Resolver(WithVersion);

    expect(typeof _badAction).toBe('function');
    expect(typeof _badResolver).toBe('function');
  });
});

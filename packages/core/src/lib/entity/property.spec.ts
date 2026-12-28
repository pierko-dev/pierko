import 'reflect-metadata';
import { Float, getMetadataStorage as getGraphqlMetadataStorage, ID, Int } from 'type-graphql';
import { getMetadataArgsStorage } from 'typeorm';
import { describe, expect, it } from 'vitest';

import { Action } from '../action/index.ts';
import { PierkoObject } from '../object/index.ts';

import { Entity } from './entity.ts';
import { getProperties, getPropertyNames, Property } from './property.ts';

describe('@Property decorator metadata and TypeORM column/relation mapping', () => {
  it('infers TypeORM column types from explicit type thunks without emitDecoratorMetadata', () => {
    class CustomPayload extends PierkoObject {}

    class MetricEntity extends Entity() {
      @Property(() => String)
      name!: string;

      @Property(() => Number)
      count!: number;

      @Property(() => Boolean)
      enabled!: boolean;

      @Property(() => Date)
      recordedAt!: Date;

      @Property(() => Int)
      rank!: number;

      @Property(() => Float)
      score!: number;

      @Property(() => ID)
      externalId!: string;

      @Property(() => [String])
      tags!: Array<string>;

      @Property(() => [CustomPayload])
      snapshots!: Array<CustomPayload>;

      @Property(() => CustomPayload)
      payload!: CustomPayload;

      @Property(() => String, { nullable: true, column: { type: 'text', unique: true } })
      notes?: string | null;
    }

    const columns = getMetadataArgsStorage().columns.filter(({ target }) => target === MetricEntity);
    const byName = new Map(columns.map(({ options, propertyName }) => [propertyName, options]));

    expect(byName.get('name')).toMatchObject({ type: String, nullable: false });
    expect(byName.get('count')).toMatchObject({ type: Number, nullable: false });
    expect(byName.get('enabled')).toMatchObject({ type: Boolean, nullable: false });
    expect(byName.get('recordedAt')).toMatchObject({ type: Date, nullable: false });
    expect(byName.get('rank')).toMatchObject({ type: 'int', nullable: false });
    expect(byName.get('score')).toMatchObject({ type: 'float', nullable: false });
    expect(byName.get('externalId')).toMatchObject({ type: 'varchar', nullable: false });
    expect(byName.get('tags')).toMatchObject({ type: String, array: true, nullable: false });
    expect(byName.get('snapshots')).toMatchObject({ type: 'simple-json', nullable: false });
    expect(byName.get('payload')).toMatchObject({ type: 'simple-json', nullable: false });
    expect(byName.get('notes')).toMatchObject({ type: 'text', unique: true, nullable: true });
  });

  it('registers TypeORM relations for many-to-one, one-to-many, many-to-many, one-to-one, and explicit overrides', () => {
    class ProfileEntity extends Entity() {}
    class TagEntity extends Entity() {}

    class AuthorEntity extends Entity() {
      @Property(() => ProfileEntity, { relation: { main: true } })
      profile!: ProfileEntity;

      @Property(() => [TagEntity], { relation: { main: true } })
      tags!: Array<TagEntity>;

      @Property(() => [ProfileEntity], { relation: { inverseSide: 'author' } })
      followers!: Array<ProfileEntity>;

      @Property(() => ProfileEntity, { relation: { inverseSide: 'managedBy' } })
      manager!: ProfileEntity;

      @Property(() => ProfileEntity, { relation: { type: 'one-to-one', inverseSide: 'owner' } })
      secondaryProfile!: ProfileEntity;
    }

    const { joinColumns, joinTables, relations } = getMetadataArgsStorage();
    const authorRelations = relations.filter(({ target }) => target === AuthorEntity);
    const byName = new Map(authorRelations.map(({ propertyName, relationType }) => [propertyName, relationType]));

    expect(byName.get('profile')).toBe('one-to-one');
    expect(byName.get('tags')).toBe('many-to-many');
    expect(byName.get('followers')).toBe('one-to-many');
    expect(byName.get('manager')).toBe('many-to-one');
    expect(byName.get('secondaryProfile')).toBe('one-to-one');

    const authorJoinColumns = joinColumns
      .filter(({ target }) => target === AuthorEntity)
      .map(({ propertyName }) => propertyName);
    expect(authorJoinColumns).toContain('profile');
    expect(authorJoinColumns).toContain('manager');

    const authorJoinTables = joinTables
      .filter(({ target }) => target === AuthorEntity)
      .map(({ propertyName }) => propertyName);
    expect(authorJoinTables).toContain('tags');
  });

  it('does not register TypeORM columns for PierkoObjects or Actions, and only registers GraphQL fields on Entities/PierkoObjects', () => {
    class SampleDto extends PierkoObject {
      @Property(() => String)
      label!: string;
    }

    class SampleAction extends Action() {
      @Property(() => String)
      input!: string;

      handle() {
        // noop
      }
    }

    const { columns } = getMetadataArgsStorage();
    expect(columns.some(({ target }) => target === SampleDto)).toBe(false);
    expect(columns.some(({ target }) => target === SampleAction)).toBe(false);

    const { fields: gqlFields } = getGraphqlMetadataStorage();
    expect(gqlFields.some(({ name, target }) => target === SampleDto && name === 'label')).toBe(true);
    expect(gqlFields.some(({ name, target }) => target === SampleAction && name === 'input')).toBe(false);
  });

  it('allows derived classes to override ancestor @Property metadata', () => {
    class BaseInput extends PierkoObject {
      @Property(() => String)
      code!: string;

      @Property(() => Number)
      amount!: number;
    }

    class DerivedInput extends BaseInput {
      @Property(() => String, { nullable: true, defaultValue: 'DEFAULT' })
      override code = 'DEFAULT';
    }

    expect(getPropertyNames(DerivedInput)).toEqual(['code', 'amount']);
    const props = getProperties(DerivedInput);
    expect(props[0]).toMatchObject({ name: 'code', nullable: true, defaultValue: 'DEFAULT' });
    expect(props[1]).toMatchObject({ name: 'amount', nullable: false });
  });

  it('throws when @Property is applied to a symbol key', () => {
    const sym = Symbol('badKey');
    const decorator = Property(() => String);

    expect(() => decorator({}, sym)).toThrow('@Property only supports string property keys');
  });
});

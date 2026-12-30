import 'reflect-metadata';
import { ID, Int } from 'type-graphql';
import { describe, expect, it } from 'vitest';

import { PierkoObject } from '../object/index.ts';

import { createEntityTrait, createSystemEntityTrait, Entity } from './entity.ts';
import { copySelectedProperties } from './fields.ts';
import { getProperties, Property } from './property.ts';
import { WithSoftDelete, WithTimestamps, WithVersion } from './traits/index.ts';

class AuthorEntity extends Entity() {
  @Property(() => String)
  handle!: string;
}

class EmbeddedMeta extends PierkoObject {
  @Property(() => String)
  source!: string;
}

class PostEntity extends Entity(WithTimestamps, WithSoftDelete, WithVersion) {
  @Property(() => String, { field: { description: 'Post title' } })
  title!: string;

  @Property(() => Int, { defaultValue: 0 })
  views!: number;

  @Property(() => EmbeddedMeta, { nullable: true })
  meta?: EmbeddedMeta | null;

  @Property(() => AuthorEntity, { relation: { inverseSide: 'posts' }, nullable: true })
  author?: AuthorEntity | null;
}

describe('copySelectedProperties', () => {
  it('copies writable non-relation properties from an Entity while stripping system fields', () => {
    class Target {}

    copySelectedProperties(PostEntity, Target);

    const props = getProperties(Target);
    expect(props.map(({ name }) => name)).toEqual(['title', 'views', 'meta']);
    expect(props.find(({ name }) => name === 'title')?.options.field).toEqual({ description: 'Post title' });
    expect(props.find(({ name }) => name === 'views')?.defaultValue).toBe(0);
  });

  it('supports pick, omit, partial (auto-including required ID! on entities), and explicit id: false', () => {
    class PickedTarget {}
    copySelectedProperties(PostEntity, PickedTarget, { pick: ['title'] });
    expect(getProperties(PickedTarget).map(({ name }) => name)).toEqual(['title']);

    class PartialTarget {}
    copySelectedProperties(PostEntity, PartialTarget, { omit: ['meta'], partial: true });
    const partialProps = getProperties(PartialTarget);
    expect(partialProps.map(({ name }) => name)).toEqual(['id', 'title', 'views']);
    expect(partialProps[0]).toMatchObject({ name: 'id', nullable: false });
    expect(partialProps[0].type()).toBe(ID);
    expect(partialProps.find(({ name }) => name === 'title')?.nullable).toBe(true);
    expect(partialProps.find(({ name }) => name === 'views')?.nullable).toBe(true);
    expect(partialProps.find(({ name }) => name === 'views')?.defaultValue).toBeUndefined();

    class PartialNoIdTarget {}
    copySelectedProperties(PostEntity, PartialNoIdTarget, { omit: ['meta'], partial: true, id: false });
    expect(getProperties(PartialNoIdTarget).map(({ name }) => name)).toEqual(['title', 'views']);
  });

  it('strips custom system traits created with createSystemEntityTrait while keeping custom writable entity traits', () => {
    const WithAuditSequence = createSystemEntityTrait((BaseClass) => {
      class AuditSequenced extends BaseClass {
        @Property(() => Int)
        auditSeq!: number;
      }

      return AuditSequenced;
    });

    const WithSlug = createEntityTrait((BaseClass) => {
      class Slugged extends BaseClass {
        @Property(() => String)
        slug!: string;
      }

      return Slugged;
    });

    class CustomTraitEntity extends Entity(WithAuditSequence, WithSlug) {
      @Property(() => String)
      title!: string;
    }

    class Target {}
    copySelectedProperties(CustomTraitEntity, Target);

    expect(getProperties(Target).map(({ name }) => name)).toEqual(['slug', 'title']);
  });

  it('throws clear errors for unknown fields or combining pick and omit', () => {
    class Target {}

    // @ts-expect-error unknownField is not a writable field on PostEntity
    expect(() => copySelectedProperties(PostEntity, Target, { pick: ['unknownField'] })).toThrow(
      'Cannot pick unknown or non-writable field(s) (unknownField) from "PostEntity".',
    );
    // @ts-expect-error author is a relation and not a writable field on PostEntity
    expect(() => copySelectedProperties(PostEntity, Target, { omit: ['author'] })).toThrow(
      'Cannot omit unknown or non-writable field(s) (author) from "PostEntity".',
    );
    // @ts-expect-error pick and omit are mutually exclusive
    expect(() => copySelectedProperties(PostEntity, Target, { pick: ['title'], omit: ['views'] })).toThrow(
      'Cannot specify both "pick" and "omit" when deriving fields from "PostEntity".',
    );
  });
});

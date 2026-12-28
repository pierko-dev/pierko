import 'reflect-metadata';
import { Int } from 'type-graphql';
import { getMetadataArgsStorage } from 'typeorm';
import { describe, expect, it } from 'vitest';

import { PierkoObject } from '../object/index.ts';
import { getPrototypeChain } from '../utils/index.ts';

import { applyDefaultColumnTypes } from './column-types.ts';
import { Entity } from './entity.ts';
import { Property } from './property.ts';
import { WithSoftDelete, WithTimestamps } from './traits/index.ts';

const collectEntityColumns = (EntityClass: object) => {
  const protoChain = getPrototypeChain(EntityClass);

  return new Map(
    getMetadataArgsStorage()
      .columns.filter((col) => protoChain.some((target) => target === col.target))
      .map((col) => [col.propertyName, col.options]),
  );
};

describe('entity defaultColumnTypes and driver resolution', () => {
  it('adapts inferred date, timestamp, soft-delete, primitive-array, and JSON columns across drivers while preserving explicit @Property overrides', () => {
    class EmbeddedMeta extends PierkoObject {}

    class MultiDriverEntity extends Entity(WithTimestamps, WithSoftDelete) {
      @Property(() => Date)
      publishedAt!: Date;

      @Property(() => [String])
      tags!: Array<string>;

      @Property(() => [Int])
      scores!: Array<number>;

      @Property(() => [Date])
      milestones!: Array<Date>;

      @Property(() => [EmbeddedMeta])
      snapshots!: Array<EmbeddedMeta>;

      @Property(() => EmbeddedMeta)
      metadata!: EmbeddedMeta;

      @Property(() => Date, { column: { type: 'date' } })
      explicitDate!: Date;

      @Property(() => [String], { column: { type: 'simple-array' } })
      explicitArray!: Array<string>;
    }

    // 1. Driver-agnostic placeholders before applyDefaultColumnTypes runs
    let cols = collectEntityColumns(MultiDriverEntity);
    expect(cols.get('createdAt')?.type).toBeUndefined();
    expect(cols.get('updatedAt')?.type).toBeUndefined();
    expect(cols.get('deletedAt')?.type).toBeUndefined();
    expect(cols.get('publishedAt')).toMatchObject({ type: Date });
    expect(cols.get('tags')).toMatchObject({ type: String, array: true });
    expect(cols.get('scores')).toMatchObject({ type: 'int', array: true });
    expect(cols.get('milestones')).toMatchObject({ type: Date, array: true });
    expect(cols.get('snapshots')).toMatchObject({ type: 'simple-json' });
    expect(cols.get('metadata')).toMatchObject({ type: 'simple-json' });
    expect(cols.get('explicitDate')).toMatchObject({ type: 'date' });
    expect(cols.get('explicitArray')).toMatchObject({ type: 'simple-array' });

    // 2. Postgres
    applyDefaultColumnTypes(MultiDriverEntity, 'postgres');
    cols = collectEntityColumns(MultiDriverEntity);
    expect(cols.get('createdAt')).toMatchObject({ type: 'timestamptz' });
    expect(cols.get('updatedAt')).toMatchObject({ type: 'timestamptz' });
    expect(cols.get('deletedAt')).toMatchObject({ type: 'timestamptz' });
    expect(cols.get('publishedAt')).toMatchObject({ type: 'timestamptz' });
    expect(cols.get('tags')).toMatchObject({ type: String, array: true });
    expect(cols.get('scores')).toMatchObject({ type: 'int', array: true });
    expect(cols.get('milestones')).toMatchObject({ type: 'timestamptz', array: true });
    expect(cols.get('snapshots')).toMatchObject({ type: 'jsonb' });
    expect(cols.get('metadata')).toMatchObject({ type: 'jsonb' });
    expect(cols.get('explicitDate')).toMatchObject({ type: 'date' });
    expect(cols.get('explicitArray')).toMatchObject({ type: 'simple-array' });

    // 3. SQLite
    applyDefaultColumnTypes(MultiDriverEntity, 'better-sqlite3');
    cols = collectEntityColumns(MultiDriverEntity);
    expect(cols.get('createdAt')).toMatchObject({ type: 'datetime' });
    expect(cols.get('updatedAt')).toMatchObject({ type: 'datetime' });
    expect(cols.get('deletedAt')).toMatchObject({ type: 'datetime' });
    expect(cols.get('publishedAt')).toMatchObject({ type: 'datetime' });
    expect(cols.get('tags')).toMatchObject({ type: 'simple-json' });
    expect(cols.get('tags')?.array).toBeUndefined();
    expect(cols.get('scores')).toMatchObject({ type: 'simple-json' });
    expect(cols.get('scores')?.array).toBeUndefined();
    expect(cols.get('milestones')).toMatchObject({ type: 'simple-json' });
    expect(cols.get('snapshots')).toMatchObject({ type: 'simple-json' });
    expect(cols.get('metadata')).toMatchObject({ type: 'simple-json' });
    // Explicit @Property(..., { column }) definitions are untouched
    expect(cols.get('explicitDate')).toMatchObject({ type: 'date' });
    expect(cols.get('explicitArray')).toMatchObject({ type: 'simple-array' });

    // 4. MySQL / MariaDB
    applyDefaultColumnTypes(MultiDriverEntity, 'mariadb');
    cols = collectEntityColumns(MultiDriverEntity);
    expect(cols.get('createdAt')).toMatchObject({ type: 'datetime' });
    expect(cols.get('publishedAt')).toMatchObject({ type: 'datetime' });
    expect(cols.get('tags')).toMatchObject({ type: 'json' });
    expect(cols.get('tags')?.array).toBeUndefined();
    expect(cols.get('snapshots')).toMatchObject({ type: 'json' });
    expect(cols.get('metadata')).toMatchObject({ type: 'json' });

    // 5. Other driver (e.g. mssql): trait date columns drop explicit type for driver default, regular Date falls back to Date
    applyDefaultColumnTypes(MultiDriverEntity, 'mssql');
    cols = collectEntityColumns(MultiDriverEntity);
    expect(cols.get('createdAt')?.type).toBeUndefined();
    expect(cols.get('deletedAt')?.type).toBeUndefined();
    expect(cols.get('publishedAt')).toMatchObject({ type: Date });
    expect(cols.get('tags')).toMatchObject({ type: 'simple-json' });

    // 6. Idempotent switch back to Postgres with custom defaultColumnTypes overrides
    applyDefaultColumnTypes(MultiDriverEntity, 'postgres', { date: 'timestamp', json: 'json' });
    cols = collectEntityColumns(MultiDriverEntity);
    expect(cols.get('createdAt')).toMatchObject({ type: 'timestamp' });
    expect(cols.get('publishedAt')).toMatchObject({ type: 'timestamp' });
    expect(cols.get('milestones')).toMatchObject({ type: 'timestamp', array: true });
    expect(cols.get('tags')).toMatchObject({ type: String, array: true });
    expect(cols.get('scores')).toMatchObject({ type: 'int', array: true });
    expect(cols.get('snapshots')).toMatchObject({ type: 'json' });
    expect(cols.get('metadata')).toMatchObject({ type: 'json' });
    expect(cols.get('explicitDate')).toMatchObject({ type: 'date' });
  });
});

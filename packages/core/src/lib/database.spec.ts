import 'reflect-metadata';
import { getMetadataStorage as getGraphqlMetadataStorage } from 'type-graphql';
import { type DataSourceOptions, getMetadataArgsStorage } from 'typeorm';
import { afterEach, describe, expect, it, vi } from 'vitest';

const { importFolderMock, initializedDataSources, FakeDataSource } = vi.hoisted(() => {
  const initialized: Array<{ options: DataSourceOptions }> = [];

  class MockDataSource {
    readonly options: DataSourceOptions;
    isInitialized = false;

    constructor(options: DataSourceOptions) {
      this.options = options;
    }

    async initialize() {
      this.isInitialized = true;
      initialized.push(this);
      return this;
    }
  }

  return {
    importFolderMock: vi.fn(),
    initializedDataSources: initialized,
    FakeDataSource: MockDataSource,
  };
});

vi.mock('typeorm', async (importOriginal) => {
  const actual = await importOriginal<typeof import('typeorm')>();
  return {
    ...actual,
    DataSource: FakeDataSource,
  };
});

vi.mock('./utils/index.ts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./utils/index.ts')>();
  return {
    ...actual,
    importFolder: importFolderMock,
  };
});

import { db, initializeDatabase } from './database.ts';
import { Entity, Property, WithTimestamps, WithTotalCount } from './entity/index.ts';
import { getPrototypeChain } from './utils/index.ts';

describe('initializeDatabase', () => {
  afterEach(() => {
    initializedDataSources.length = 0;
    importFolderMock.mockReset();
  });

  it('registers explicit entities, sets Entity.Connection, initializes DataSource, and populates db', async () => {
    class ExplicitOrder extends Entity() {
      @Property(() => String)
      sku!: string;
    }

    await initializeDatabase({
      entities: [ExplicitOrder],
      mainSource: {
        type: 'postgres',
        host: 'localhost',
        database: 'pierko_test',
      },
    });

    expect(initializedDataSources).toHaveLength(1);
    expect(ExplicitOrder.Connection).toBeTypeOf('function');

    const typeormTables = getMetadataArgsStorage().tables;
    expect(typeormTables.some((table) => table.target === ExplicitOrder)).toBe(true);

    const gqlObjects = getGraphqlMetadataStorage().objectTypes;
    expect(gqlObjects.some((obj) => obj.target === ExplicitOrder)).toBe(true);
    expect(gqlObjects.some((obj) => obj.name === 'ExplicitOrderEdge')).toBe(true);
    expect(gqlObjects.some((obj) => obj.name === 'ExplicitOrderConnection')).toBe(true);

    expect(db).toBeInstanceOf(FakeDataSource);
    expect(db.options.database).toBe('pierko_test');
  });

  it('loads entities from a directory path, excludes additionalSources subdirs, and initializes additionalSources', async () => {
    class MainUser extends Entity() {}
    class AnalyticsEvent extends Entity() {}

    importFolderMock.mockImplementation(async (dir: string) => {
      if (dir.endsWith('/analytics')) {
        return [{ AnalyticsEvent, helper: () => null }];
      }

      return [{ MainUser, notAnEntity: 123 }];
    });

    await initializeDatabase({
      entities: '/virtual/entities',
      mainSource: {
        type: 'postgres',
        database: 'main_db',
      },
      additionalSources: [
        {
          name: 'analytics',
          type: 'postgres',
          database: 'analytics_db',
        },
      ],
    });

    expect(importFolderMock).toHaveBeenCalledWith('/virtual/entities', ['analytics/**']);
    expect(importFolderMock).toHaveBeenCalledWith('/virtual/entities/analytics', []);
    expect(initializedDataSources).toHaveLength(2);

    expect(MainUser.Connection).toBeTypeOf('function');
    expect(AnalyticsEvent.Connection).toBeTypeOf('function');

    expect(db.sources.analytics).toBeInstanceOf(FakeDataSource);
    expect(db.sources.analytics.options.database).toBe('analytics_db');
  });

  it('supports explicit arrays, nested folders, and external folders for additionalSources[].entities', async () => {
    class PrimaryRecord extends Entity() {}
    class InlineBillingRecord extends Entity() {}
    class NestedAuditRecord extends Entity() {}
    class ExternalArchiveRecord extends Entity() {}

    importFolderMock.mockImplementation(async (dir: string) => {
      if (dir === '/virtual/entities/sub/audit') {
        return [{ NestedAuditRecord }];
      }

      if (dir === '/external/archive-entities') {
        return [{ ExternalArchiveRecord }];
      }

      return [{ PrimaryRecord }];
    });

    await initializeDatabase({
      entities: '/virtual/entities',
      mainSource: {
        type: 'postgres',
        database: 'primary_db',
      },
      additionalSources: [
        {
          name: 'billing',
          entities: [InlineBillingRecord],
          type: 'postgres',
          database: 'billing_db',
        },
        {
          name: 'audit',
          entities: '/virtual/entities/sub/audit',
          type: 'postgres',
          database: 'audit_db',
        },
        {
          name: 'archive',
          entities: '/external/archive-entities',
          type: 'postgres',
          database: 'archive_db',
        },
      ],
    });

    // Main scan excludes nested additional folder, ignores neither explicit array nor external folder
    expect(importFolderMock).toHaveBeenCalledWith('/virtual/entities', ['sub/audit/**']);
    expect(importFolderMock).toHaveBeenCalledWith('/virtual/entities/sub/audit', []);
    expect(importFolderMock).toHaveBeenCalledWith('/external/archive-entities', []);
    expect(importFolderMock).toHaveBeenCalledTimes(3);

    expect(PrimaryRecord.Connection).toBeTypeOf('function');
    expect(InlineBillingRecord.Connection).toBeTypeOf('function');
    expect(NestedAuditRecord.Connection).toBeTypeOf('function');
    expect(ExternalArchiveRecord.Connection).toBeTypeOf('function');
    expect(initializedDataSources).toHaveLength(4);
  });

  it('excludes additional-source entities and deduplicates barrel re-exports when scanning the main directory', async () => {
    class MainAccount extends Entity() {}
    class BillingInvoice extends Entity() {
      @Property(() => [String])
      lineItems!: Array<string>;
    }
    class AnalyticsMetric extends Entity() {}

    importFolderMock.mockImplementation(async (dir: string) => {
      if (dir === '/virtual/entities/analytics') {
        return [{ AnalyticsMetric }];
      }

      // Main scan discovers BillingInvoice (explicitly owned by billing), a barrel re-export of
      // AnalyticsMetric (owned by analytics), and a barrel re-export of MainAccount itself.
      return [
        { MainAccount },
        { BillingInvoice },
        { MainAccount, AnalyticsMetric },
      ];
    });

    await initializeDatabase({
      entities: '/virtual/entities',
      mainSource: {
        type: 'postgres',
        database: 'main_dedup_db',
      },
      additionalSources: [
        {
          name: 'billing',
          entities: [BillingInvoice],
          type: 'better-sqlite3',
          database: ':memory:',
        },
        {
          name: 'analytics',
          type: 'postgres',
          database: 'analytics_dedup_db',
        },
      ],
    });

    const mainDs = initializedDataSources.find((ds) => ds.options.database === 'main_dedup_db');
    const billingDs = initializedDataSources.find((ds) => ds.options.type === 'better-sqlite3');
    const analyticsDs = initializedDataSources.find((ds) => ds.options.database === 'analytics_dedup_db');

    expect(mainDs?.options.entities).toEqual([MainAccount]);
    expect(billingDs?.options.entities).toEqual([BillingInvoice]);
    expect(analyticsDs?.options.entities).toEqual([AnalyticsMetric]);

    // BillingInvoice was only registered on its SQLite source (never mutated by main's Postgres driver)
    const invoiceLineItemsCol = getMetadataArgsStorage().columns.find(
      (col) => col.target === BillingInvoice && col.propertyName === 'lineItems',
    );
    expect(invoiceLineItemsCol?.options).toMatchObject({ type: 'simple-json' });
    expect(invoiceLineItemsCol?.options.array).toBeUndefined();
  });

  it('throws when the same entity class is assigned to multiple database sources', async () => {
    class SharedEntity extends Entity() {}

    await expect(
      initializeDatabase({
        entities: [SharedEntity],
        mainSource: { type: 'postgres', database: 'main_conflict' },
        additionalSources: [
          {
            name: 'replica',
            entities: [SharedEntity],
            type: 'postgres',
            database: 'replica_conflict',
          },
        ],
      }),
    ).rejects.toThrow('Entity "SharedEntity" is registered in multiple database sources ("replica" and "main")');

    await expect(
      initializeDatabase({
        entities: [],
        mainSource: { type: 'postgres', database: 'main_ok' },
        additionalSources: [
          {
            name: 'sourceA',
            entities: [SharedEntity],
            type: 'postgres',
            database: 'a_conflict',
          },
          {
            name: 'sourceB',
            entities: [SharedEntity],
            type: 'postgres',
            database: 'b_conflict',
          },
        ],
      }),
    ).rejects.toThrow('Entity "SharedEntity" is registered in multiple database sources ("sourceA" and "sourceB")');
  });

  it('adapts entity column types per source driver and applies db/source defaultColumnTypes overrides', async () => {
    class MainSqliteRecord extends Entity(WithTimestamps) {
      @Property(() => [String])
      tags!: Array<string>;
    }

    class AnalyticsMysqlEvent extends Entity(WithTimestamps) {
      @Property(() => [String])
      labels!: Array<string>;
    }

    importFolderMock.mockImplementation(async (dir: string) => {
      if (dir.endsWith('/analytics')) {
        return [{ AnalyticsMysqlEvent }];
      }

      return [{ MainSqliteRecord }];
    });

    await initializeDatabase({
      entities: '/virtual/multi-driver',
      defaultColumnTypes: { date: 'datetime' },
      mainSource: {
        type: 'better-sqlite3',
        database: ':memory:',
      },
      additionalSources: [
        {
          name: 'analytics',
          type: 'mysql',
          database: 'analytics_mysql',
          defaultColumnTypes: { date: 'timestamp' },
        },
      ],
    });

    const getColumns = (EntityClass: object) => {
      const chain = getPrototypeChain(EntityClass);

      return new Map(
        getMetadataArgsStorage()
          .columns.filter((col) => chain.some((target) => target === col.target))
          .map((col) => [col.propertyName, col.options]),
      );
    };

    const sqliteCols = getColumns(MainSqliteRecord);
    expect(sqliteCols.get('createdAt')).toMatchObject({ type: 'datetime' });
    expect(sqliteCols.get('tags')).toMatchObject({ type: 'simple-json' });
    expect(sqliteCols.get('tags')?.array).toBeUndefined();

    const mysqlCols = getColumns(AnalyticsMysqlEvent);
    expect(mysqlCols.get('createdAt')).toMatchObject({ type: 'timestamp' });
    expect(mysqlCols.get('labels')).toMatchObject({ type: 'json' });
    expect(mysqlCols.get('labels')?.array).toBeUndefined();
  });

  it('applies db.connection defaults and lets per-entity WithTotalCount(...) override totalCount behavior', async () => {
    class DefaultConnEntity extends Entity() {}
    class FeedConnEntity extends Entity(WithTotalCount(false)) {}
    class RequiredConnEntity extends Entity(WithTotalCount()) {}

    await initializeDatabase({
      entities: [DefaultConnEntity, FeedConnEntity, RequiredConnEntity],
      connection: { totalCount: 'nullable' },
      mainSource: {
        type: 'postgres',
        database: 'connection_opts_test',
      },
    });

    const gqlFields = getGraphqlMetadataStorage().fields;
    const totalCountField = (target: object) =>
      gqlFields.find((field) => field.target === target && field.name === 'totalCount');

    // Inherits db.connection = { totalCount: 'nullable' } -> nullable Int
    expect(totalCountField(DefaultConnEntity.Connection)?.typeOptions.nullable).toBe(true);

    // Per-entity WithTotalCount(false) -> totalCount omitted from schema
    expect(totalCountField(FeedConnEntity.Connection)).toBeUndefined();

    // Per-entity WithTotalCount() -> required Int!
    expect(totalCountField(RequiredConnEntity.Connection)?.typeOptions.nullable).toBe(false);
  });
});

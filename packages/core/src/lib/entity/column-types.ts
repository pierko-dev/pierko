import { type ColumnType, type DataSourceOptions, getMetadataArgsStorage } from 'typeorm';

import { getPrototypeChain } from '../utils/index.ts';

export type PierkoArrayColumnStrategy = 'native' | 'json' | 'simple-array' | 'simple-json';

export type PierkoDefaultColumnTypes = {
  /**
   * Default SQL column type for inferred `Date` properties, `WithTimestamps`, and `WithSoftDelete`
   * (default: `'timestamptz'` on Postgres, `'datetime'` on MySQL/MariaDB and SQLite).
   */
  date?: ColumnType;
  /**
   * Default SQL column type for inferred JSON / complex array columns
   * (default: `'jsonb'` on Postgres, `'json'` on MySQL/MariaDB, `'simple-json'` on SQLite).
   */
  json?: ColumnType;
  /**
   * Default storage strategy for inferred primitive array columns (`[String]`, `[Int]`, etc.):
   * - `'native'`: driver-native array column (`{ type: elementType, array: true }`, default on Postgres)
   * - `'json'`: native JSON column (`{ type: 'json' }`, default on MySQL/MariaDB)
   * - `'simple-json'`: JSON-serialized text column (`{ type: 'simple-json' }`, default on SQLite and fallback)
   * - `'simple-array'`: comma-separated text column (`{ type: 'simple-array' }`)
   */
  array?: PierkoArrayColumnStrategy;
};

export type InferredColumnKind = { kind: 'date' } | { kind: 'primitive-array'; elementType: ColumnType } | { kind: 'json' };

type ResolvedDriverColumnDefaults = {
  date?: ColumnType;
  json: ColumnType;
  array: PierkoArrayColumnStrategy;
};

export type PierkoDataSourceOptions = Exclude<DataSourceOptions, { type: 'mongodb' }>;
export type PierkoDriverType = PierkoDataSourceOptions['type'];

const PG_DEFAULTS: ResolvedDriverColumnDefaults = { date: 'timestamptz', json: 'jsonb', array: 'native' };
const MYSQL_DEFAULTS: ResolvedDriverColumnDefaults = { date: 'datetime', json: 'json', array: 'json' };
const SQLITE_DEFAULTS: ResolvedDriverColumnDefaults = { date: 'datetime', json: 'simple-json', array: 'simple-json' };
const FALLBACK_DEFAULTS: ResolvedDriverColumnDefaults = { date: undefined, json: 'simple-json', array: 'simple-json' };

const DRIVER_COLUMN_DEFAULTS: Record<PierkoDriverType, ResolvedDriverColumnDefaults> = {
  postgres: PG_DEFAULTS,
  'aurora-postgres': PG_DEFAULTS,
  cockroachdb: PG_DEFAULTS,
  mysql: MYSQL_DEFAULTS,
  'aurora-mysql': MYSQL_DEFAULTS,
  mariadb: MYSQL_DEFAULTS,
  'better-sqlite3': SQLITE_DEFAULTS,
  sqljs: SQLITE_DEFAULTS,
  capacitor: SQLITE_DEFAULTS,
  cordova: SQLITE_DEFAULTS,
  'react-native': SQLITE_DEFAULTS,
  expo: SQLITE_DEFAULTS,
  nativescript: SQLITE_DEFAULTS,
  mssql: FALLBACK_DEFAULTS,
  oracle: FALLBACK_DEFAULTS,
  sap: FALLBACK_DEFAULTS,
  spanner: FALLBACK_DEFAULTS,
};

const inferredColumnRegistry = new WeakMap<object, Map<string, InferredColumnKind>>();

export const recordInferredColumn = (targetConstructor: object, propertyName: string, kind: InferredColumnKind) => {
  const existing = inferredColumnRegistry.get(targetConstructor);

  if (existing) {
    existing.set(propertyName, kind);
  } else {
    inferredColumnRegistry.set(targetConstructor, new Map([[propertyName, kind]]));
  }
};

/**
 * Adapts Pierko-inferred TypeORM column metadata along `EntityClass`'s prototype chain
 * for the active `DataSource` driver and optional `defaultColumnTypes` overrides.
 * Explicit user `@Property(..., { column })` definitions are never modified.
 */
export const applyDefaultColumnTypes = (
  EntityClass: object,
  driverType: PierkoDriverType,
  overrides?: PierkoDefaultColumnTypes,
) => {
  const defaults = DRIVER_COLUMN_DEFAULTS[driverType];
  const array = overrides?.array ?? defaults.array;
  const date = overrides?.date ?? defaults.date;
  const json = overrides?.json ?? defaults.json;
  const { columns } = getMetadataArgsStorage();

  for (const current of getPrototypeChain(EntityClass)) {
    const inferredColumns = inferredColumnRegistry.get(current);

    if (!inferredColumns) {
      continue;
    }

    for (const [name, inferred] of inferredColumns) {
      const columnMeta = columns.find(({ propertyName, target }) => target === current && propertyName === name);

      if (!columnMeta) {
        continue;
      }

      switch (inferred.kind) {
        case 'date': {
          if (date !== undefined) {
            columnMeta.options.type = date;
          } else if (columnMeta.mode === 'regular') {
            // Regular @Column() requires an explicit type without emitDecoratorMetadata;
            // TypeORM maps Date to each driver's native datetime column.
            columnMeta.options.type = Date;
          } else {
            // @CreateDateColumn / @UpdateDateColumn / @DeleteDateColumn pick the driver default when unset.
            delete columnMeta.options.type;
          }
          break;
        }
        case 'json': {
          columnMeta.options.type = json;
          delete columnMeta.options.array;
          break;
        }
        case 'primitive-array': {
          if (array === 'native') {
            columnMeta.options.type = inferred.elementType === Date ? (date ?? Date) : inferred.elementType;
            columnMeta.options.array = true;
          } else {
            columnMeta.options.type = array;
            delete columnMeta.options.array;
          }
          break;
        }
      }
    }
  }
};

import { isAbsolute, join, relative, sep } from 'node:path';

import { ObjectType } from 'type-graphql';
import { DataSource, Entity as TypeOrmEntity } from 'typeorm';

import {
  applyDefaultColumnTypes,
  isPierkoEntity,
  type PierkoDataSourceOptions,
  type PierkoDefaultColumnTypes,
  type PierkoDriverType,
  type PierkoEntity,
  type PierkoEntityConnectionOptions,
} from './entity/index.ts';
import { getEntityTotalCount } from './entity/traits/total-count.ts';
import { Connection, Edge, Node } from './relay/index.ts';
import { importFolder, resolveDefaultDir } from './utils/index.ts';

type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;
type PierkoSourceOptions = DistributiveOmit<PierkoDataSourceOptions, 'entities'>;

export type PierkoDatabaseOptions = {
  /** Explicit entity classes or a directory path to scan (default: `<entryDir>/entities` or `<cwd>/entities`). */
  entities?: Array<PierkoEntity> | string;
  defaultColumnTypes?: PierkoDefaultColumnTypes;
  connection?: PierkoEntityConnectionOptions;
  mainSource: PierkoSourceOptions;
  additionalSources?: Array<
    PierkoSourceOptions & {
      name: string;
      /** Explicit entity classes or a directory path to scan (default: `<rootEntitiesDir>/<name>`). */
      entities?: Array<PierkoEntity> | string;
      defaultColumnTypes?: PierkoDefaultColumnTypes;
      connection?: PierkoEntityConnectionOptions;
    }
  >;
};

export type PierkoDb = DataSource & {
  readonly sources: Readonly<Record<string, DataSource>>;
};

export const db = {} as PierkoDb;

const registerEntities = (
  entities: Array<PierkoEntity>,
  driverType: PierkoDriverType,
  defaultColumnTypes?: PierkoDefaultColumnTypes,
  defaultConnectionOptions?: PierkoEntityConnectionOptions,
) => {
  for (const Entity of entities) {
    TypeOrmEntity()(Entity);
    ObjectType({ implements: Node })(Entity);
    applyDefaultColumnTypes(Entity, driverType, defaultColumnTypes);

    const totalCount = getEntityTotalCount(Entity) ?? defaultConnectionOptions?.totalCount;
    const EntityEdge = Edge(Entity);
    const EntityConnection = Connection(EntityEdge, totalCount !== undefined ? { totalCount } : undefined);

    Object.assign(Entity, { Connection: EntityConnection });
  }

  return entities;
};

const discoverEntities = async (dir: string, ignore: Array<string> = [], exclude?: ReadonlySet<PierkoEntity>) => {
  const modules = await importFolder(dir, ignore);
  const discovered = new Set(modules.flatMap((module) => Object.values(module).filter(isPierkoEntity)));

  return [...discovered].filter((entity) => (exclude ? !exclude.has(entity) : true));
};

const getIgnoredAdditionalDirs = (rootDir: string, additionalSources: PierkoDatabaseOptions['additionalSources'] = []) =>
  additionalSources.flatMap(({ entities: sourceEntities, name }) => {
    if (Array.isArray(sourceEntities)) {
      return [];
    }

    if (sourceEntities === undefined) {
      return [`${name}/**`];
    }

    const rel = relative(rootDir, sourceEntities);

    if (rel && !rel.startsWith('..') && !isAbsolute(rel)) {
      return [`${rel.split(sep).join('/')}/**`];
    }

    return [];
  });

const assertUniqueOwnership = (
  claimedBySource: Map<PierkoEntity, string>,
  sourceName: string,
  Entities: ReadonlyArray<PierkoEntity>,
) => {
  for (const Entity of Entities) {
    const existingSource = claimedBySource.get(Entity);

    if (existingSource) {
      throw new Error(
        `Entity "${Entity.name}" is registered in multiple database sources ("${existingSource}" and "${sourceName}"). An entity may only belong to one DataSource.`,
      );
    }

    claimedBySource.set(Entity, sourceName);
  }
};

const resolveMainEntities = (
  entities: PierkoDatabaseOptions['entities'],
  additionalSources: PierkoDatabaseOptions['additionalSources'],
  exclude: ReadonlySet<PierkoEntity>,
) => {
  if (Array.isArray(entities)) {
    return [...new Set(entities)];
  }

  const rootDir = entities ?? resolveDefaultDir('entities');

  return discoverEntities(rootDir, getIgnoredAdditionalDirs(rootDir, additionalSources), exclude);
};

const createDataSources = async ({
  entities,
  defaultColumnTypes,
  connection,
  mainSource,
  additionalSources,
}: PierkoDatabaseOptions) => {
  const resolveRootDir = () => (typeof entities === 'string' ? entities : resolveDefaultDir('entities'));
  const claimedBySource = new Map<PierkoEntity, string>();

  const resolvedAdditional = additionalSources
    ? await Promise.all(
        additionalSources.map(
          async ({
            name,
            entities: sourceEntities,
            defaultColumnTypes: sourceColumnTypes,
            connection: sourceConnection,
            ...source
          }) => ({
            name,
            source,
            columnTypes: { ...defaultColumnTypes, ...sourceColumnTypes },
            connection: { ...connection, ...sourceConnection },
            entities: Array.isArray(sourceEntities)
              ? [...new Set(sourceEntities)]
              : await discoverEntities(sourceEntities ?? join(resolveRootDir(), name)),
          }),
        ),
      )
    : [];

  for (const entry of resolvedAdditional) {
    assertUniqueOwnership(claimedBySource, entry.name, entry.entities);
  }

  const rawMainEntities = await resolveMainEntities(entities, additionalSources, new Set(claimedBySource.keys()));

  assertUniqueOwnership(claimedBySource, 'main', rawMainEntities);

  const mainEntities = registerEntities(rawMainEntities, mainSource.type, defaultColumnTypes, connection);
  const main = new DataSource({ entities: mainEntities, ...mainSource });

  const additional = Object.fromEntries(
    resolvedAdditional.map(({ columnTypes, connection: sourceConnection, entities: sourceEntities, name, source }) => [
      name,
      new DataSource({
        entities: registerEntities(sourceEntities, source.type, columnTypes, sourceConnection),
        ...source,
      }),
    ]),
  );

  return { main, additional };
};

export const initializeDatabase = async (options: PierkoDatabaseOptions) => {
  const { main, additional } = await createDataSources(options);

  await main.initialize();

  Object.setPrototypeOf(db, Object.getPrototypeOf(main));
  Object.assign(db, main);

  await Promise.all(Object.values(additional).map((connection) => connection.initialize()));

  Object.assign(db, { sources: additional });
};

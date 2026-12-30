import type { PierkoConnectionTotalCountOption } from '../../relay/index.ts';
import { getPrototypeChain } from '../../utils/index.ts';
import { createEntityTrait, isPierkoEntity } from '../entity.ts';

export type PierkoEntityConnectionOptions = {
  /**
   * Configures default `totalCount` on Relay Connections for entities in this database source:
   * - `true` (default): required `Int!`, accepts an eager `number` or lazy `() => Awaitable<number>`
   * - `'nullable'`: nullable `Int`, optional eager number or lazy thunk
   * - `false`: omit `totalCount` completely (e.g. for feeds/streams)
   */
  totalCount?: PierkoConnectionTotalCountOption;
};

type SourceTotalCountOverride = {
  entities: ReadonlySet<object>;
  totalCount: PierkoConnectionTotalCountOption;
};

const entityTotalCountRegistry = new WeakMap<object, PierkoConnectionTotalCountOption>();
let defaultConnectionTotalCount: PierkoConnectionTotalCountOption | undefined;
let sourceTotalCountOverrides: ReadonlyArray<SourceTotalCountOverride> = [];

export const getEntityTotalCount = (EntityClass: object) =>
  getPrototypeChain(EntityClass)
    .map((current) => entityTotalCountRegistry.get(current))
    .find((value) => value !== undefined);

export const configureConnectionTotalCountDefaults = (
  defaultTotalCount: PierkoConnectionTotalCountOption | undefined,
  overrides: ReadonlyArray<{ entities: ReadonlyArray<object>; totalCount: PierkoConnectionTotalCountOption }> = [],
) => {
  defaultConnectionTotalCount = defaultTotalCount;
  sourceTotalCountOverrides = overrides.map(({ entities, totalCount }) => ({
    entities: new Set(entities),
    totalCount,
  }));
};

export const resolveEntityTotalCount = (EntityClass: object): PierkoConnectionTotalCountOption | undefined => {
  if (!isPierkoEntity(EntityClass)) {
    return undefined;
  }

  return (
    getEntityTotalCount(EntityClass) ??
    sourceTotalCountOverrides.find(({ entities }) => entities.has(EntityClass))?.totalCount ??
    defaultConnectionTotalCount
  );
};

/**
 * Configures `totalCount` on Relay Connections created for this entity via `WithConnection()`
 * (`true` by default; pass `false` to omit, `'nullable'` for nullable `Int`,
 * or call `WithTotalCount()` to re-enable when disabled in database config).
 */
export const WithTotalCount = (totalCount: PierkoConnectionTotalCountOption = true) =>
  createEntityTrait((BaseClass) => {
    class TotalCountConfiguredEntity extends BaseClass {}

    entityTotalCountRegistry.set(TotalCountConfiguredEntity, totalCount);

    return TotalCountConfiguredEntity;
  });

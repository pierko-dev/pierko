import type { PierkoConnectionTotalCountOption } from '../../relay/index.ts';
import { getPrototypeChain } from '../../utils/index.ts';
import { createEntityTrait } from '../entity.ts';

export type PierkoEntityConnectionOptions = {
  /**
   * Configures `totalCount` on this entity's auto-generated `Entity.Connection`:
   * - `true` (default): required `Int!`, accepts an eager `number` or lazy `() => Awaitable<number>`
   * - `'nullable'`: nullable `Int`, optional eager number or lazy thunk
   * - `false`: omit `totalCount` completely (e.g. for feeds/streams)
   */
  totalCount?: PierkoConnectionTotalCountOption;
};

const entityTotalCountRegistry = new WeakMap<object, PierkoConnectionTotalCountOption>();

export const getEntityTotalCount = (EntityClass: object) =>
  getPrototypeChain(EntityClass)
    .map((current) => entityTotalCountRegistry.get(current))
    .find((value) => value !== undefined);

/**
 * Configures `totalCount` on this entity's auto-generated Relay Connection
 * (`true` by default; pass `false` to omit, `'nullable'` for nullable `Int`,
 * or call `WithTotalCount()` to re-enable when disabled in config).
 */
export const WithTotalCount = (totalCount: PierkoConnectionTotalCountOption = true) =>
  createEntityTrait((BaseClass) => {
    class TotalCountConfiguredEntity extends BaseClass {}

    entityTotalCountRegistry.set(TotalCountConfiguredEntity, totalCount);

    return TotalCountConfiguredEntity;
  });

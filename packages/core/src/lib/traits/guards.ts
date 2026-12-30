import type { BaseAction } from '../action/action.ts';
import { ForbiddenError } from '../errors.ts';
import type { PierkoResolver } from '../resolver/resolver.ts';
import type { Awaitable, PierkoTransport } from '../types.ts';
import { getPrototypeChain } from '../utils/index.ts';

import { createActionResolverTrait, type PierkoSharedTrait } from './shared.ts';

export type GuardContext = {
  action: BaseAction<unknown>;
  actionName: string;
  request?: Request;
  resolverName: string;
  transport: PierkoTransport;
};

export type PierkoGuard = (context: GuardContext) => Awaitable<boolean | void>;

const resolverGuardsRegistry = new WeakMap<object, ReadonlyArray<PierkoGuard>>();

/**
 * Returns all guards registered on a Resolver class and its ancestors in declaration order.
 */
export const getResolverGuards = (ResolverClass: PierkoResolver) =>
  getPrototypeChain(ResolverClass)
    .reverse()
    .flatMap((current) => resolverGuardsRegistry.get(current) ?? []);

/**
 * Executes guards sequentially. Returning `false` throws `ForbiddenError`;
 * throwing any error (such as `UnauthorizedError` or `ForbiddenError`) aborts execution.
 */
export const runGuards = async (guards: ReadonlyArray<PierkoGuard>, context: GuardContext) => {
  for (const guard of guards) {
    const allowed = await guard(context);

    if (allowed === false) {
      throw new ForbiddenError(`Access denied for "${context.resolverName}.${context.actionName}".`);
    }
  }
};

export type PierkoGuardsTrait = PierkoSharedTrait;

/**
 * Attaches one or more guards to a Resolver (shared across all of its actions)
 * or an individual Action. Guards execute on both REST and GraphQL before `handle()`.
 */
export const WithGuards = (...guards: ReadonlyArray<PierkoGuard>): PierkoGuardsTrait => {
  const snapshot = [...guards];

  return createActionResolverTrait(
    ({ guards }) => ({ guards: [...(guards ?? []), ...snapshot] }),
    (ResolverSubclass) => {
      resolverGuardsRegistry.set(ResolverSubclass, snapshot);
    },
  );
};

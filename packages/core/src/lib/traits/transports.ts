import type { PierkoResolver } from '../resolver/resolver.ts';
import type { PierkoTransport } from '../types.ts';
import { getPrototypeChain } from '../utils/index.ts';

import { createActionResolverTrait, type PierkoSharedTrait } from './shared.ts';

const resolverTransportsRegistry = new WeakMap<object, ReadonlyArray<PierkoTransport>>();

/**
 * Returns the transports explicitly configured on a Resolver class or its closest ancestor,
 * or `undefined` if no `WithTransports(...)` trait was applied to the resolver.
 */
export const getResolverTransports = (ResolverClass: PierkoResolver) => {
  const transports = getPrototypeChain(ResolverClass)
    .map((current) => resolverTransportsRegistry.get(current))
    .find((value) => value !== undefined);

  return transports ? [...transports] : undefined;
};

export type PierkoTransportsTrait = PierkoSharedTrait;

/**
 * Configures which transports expose a Resolver (all of its actions unless overridden)
 * or an individual Action (`'rest'`, `'graphql'`, or both).
 * Precedence: Action `WithTransports` > Resolver `WithTransports` > global `defaults.transports`.
 */
export const WithTransports = (...transports: ReadonlyArray<PierkoTransport>): PierkoTransportsTrait => {
  const unique = [...new Set(transports)];

  if (unique.length === 0) {
    throw new Error('WithTransports(...) requires at least one transport ("rest" or "graphql").');
  }

  return createActionResolverTrait({ transports: unique, disabled: false }, (ResolverSubclass) => {
    resolverTransportsRegistry.set(ResolverSubclass, unique);
  });
};

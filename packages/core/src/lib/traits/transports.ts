import type { PierkoResolver } from '../resolver/resolver.ts';
import type { PierkoTransport } from '../types.ts';
import { getPrototypeChain } from '../utils/index.ts';

import { createActionResolverTrait, type PierkoSharedTrait } from './shared.ts';

const resolverTransportsRegistry = new WeakMap<object, ReadonlyArray<PierkoTransport>>();
const resolverAddedTransportsRegistry = new WeakMap<object, PierkoTransport>();

/**
 * Registers a transport automatically opted into by a transport-specific Resolver trait
 * (such as `WithPath(...)`).
 */
export const registerResolverAddedTransport = (ResolverSubclass: object, transport: PierkoTransport) => {
  resolverAddedTransportsRegistry.set(ResolverSubclass, transport);
};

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

/**
 * Returns the deduplicated transports automatically added to a Resolver class (and its ancestors)
 * by transport-specific traits such as `WithPath(...)`.
 */
export const getResolverAddedTransports = (ResolverClass: PierkoResolver) => [
  ...new Set(
    getPrototypeChain(ResolverClass)
      .reverse()
      .map((current) => resolverAddedTransportsRegistry.get(current))
      .filter((value): value is PierkoTransport => value !== undefined),
  ),
];

export type PierkoTransportsTrait = PierkoSharedTrait;

/**
 * Explicitly configures the exact transports exposing a Resolver (all of its actions unless overridden)
 * or an individual Action (`'rest'`, `'graphql'`, or both).
 * Overrides any transports implicitly added by transport-specific traits (`WithREST`, `WithGraphQL`, etc.),
 * but never re-enables a `DisabledAction`.
 * Precedence: Action `WithTransports` > Resolver `WithTransports` > global `defaults.transports`.
 */
export const WithTransports = (...transports: ReadonlyArray<PierkoTransport>): PierkoTransportsTrait => {
  const unique = [...new Set(transports)];

  if (unique.length === 0) {
    throw new Error('WithTransports(...) requires at least one transport ("rest" or "graphql").');
  }

  return createActionResolverTrait({ transports: unique }, (ResolverSubclass) => {
    resolverTransportsRegistry.set(ResolverSubclass, unique);
  });
};

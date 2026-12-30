import type { PierkoResolver } from '../resolver/resolver.ts';
import { getPrototypeChain } from '../utils/index.ts';

import { createActionResolverTrait, type PierkoSharedTrait } from './shared.ts';

declare module '../action/metadata.ts' {
  interface ActionMetadataConfig {
    responseHeaders?: Readonly<Record<string, string>>;
  }
}

export type CacheControlOptions = {
  public?: boolean;
  private?: boolean;
  noCache?: boolean;
  noStore?: boolean;
  mustRevalidate?: boolean;
  immutable?: boolean;
  maxAge?: number;
  sMaxAge?: number;
  staleWhileRevalidate?: number;
};

export const normalizeResponseHeaders = (headers?: Readonly<Record<string, string>>) =>
  headers ? Object.fromEntries(Object.entries(headers).map(([name, value]) => [name.toLowerCase(), value])) : {};

export const formatCacheControl = (input: string | CacheControlOptions) => {
  if (typeof input === 'string') {
    const trimmed = input.trim();

    if (trimmed === '') {
      throw new Error('WithCacheControl(...) requires a non-empty Cache-Control directive.');
    }

    return trimmed;
  }

  if (input.public && input.private) {
    throw new Error('WithCacheControl(...) cannot specify both "public" and "private".');
  }

  const directives = [
    input.public && 'public',
    input.private && 'private',
    input.noCache && 'no-cache',
    input.noStore && 'no-store',
    input.mustRevalidate && 'must-revalidate',
    input.immutable && 'immutable',
    input.maxAge !== undefined && `max-age=${input.maxAge}`,
    input.sMaxAge !== undefined && `s-maxage=${input.sMaxAge}`,
    input.staleWhileRevalidate !== undefined && `stale-while-revalidate=${input.staleWhileRevalidate}`,
  ].filter((directive): directive is string => Boolean(directive));

  if (directives.length === 0) {
    throw new Error('WithCacheControl(...) requires at least one Cache-Control directive.');
  }

  return directives.join(', ');
};

const resolverResponseHeadersRegistry = new WeakMap<object, Record<string, string>>();

/**
 * Returns all static REST response headers registered on a Resolver class and its ancestors,
 * with derived declarations overriding ancestor declarations for the same header name.
 */
export const getResolverResponseHeaders = (ResolverClass: PierkoResolver) =>
  getPrototypeChain(ResolverClass)
    .reverse()
    .reduce<Record<string, string>>(
      (merged, current) => ({ ...merged, ...resolverResponseHeadersRegistry.get(current) }),
      {},
    );

export type PierkoResponseHeadersTrait = PierkoSharedTrait;

/**
 * Sets static HTTP response headers on REST responses for a Resolver (all of its actions)
 * or an individual Action. Action headers override Resolver headers, which override global defaults.
 */
export const WithResponseHeaders = (headers: Record<string, string>): PierkoResponseHeadersTrait => {
  const normalized = normalizeResponseHeaders(headers);

  return createActionResolverTrait(
    ({ responseHeaders }) => ({ responseHeaders: { ...responseHeaders, ...normalized } }),
    (ResolverSubclass) => {
      resolverResponseHeadersRegistry.set(ResolverSubclass, normalized);
    },
  );
};

/**
 * Sets the HTTP `Cache-Control` response header on REST responses for a Resolver (all of its actions)
 * or an individual Action.
 */
export const WithCacheControl = (directive: string | CacheControlOptions) =>
  WithResponseHeaders({ 'cache-control': formatCacheControl(directive) });

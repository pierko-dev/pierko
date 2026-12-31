import { camelCase, kebabCase } from 'change-case';
import type { ClassType } from 'type-graphql';

import { PierkoEntity } from '../entity/index.ts';
import { pipe } from '../utils/index.ts';

const PIERKO_RESOLVER = Symbol('pierko:resolver');
const PIERKO_RESOLVER_TRAIT = Symbol('pierko:resolver:trait');

export class BaseResolver {
  static [PIERKO_RESOLVER] = true;

  static get entityName() {
    return camelCase(this.name.replace(/Resolver$/, ''));
  }

  static get routeSegment() {
    return kebabCase(this.entityName);
  }

  static get routePath() {
    return `/${this.routeSegment}`;
  }
}

declare const RESOLVER_TRAIT_TARGET: unique symbol;

export type PierkoResolverTrait<T = Record<string, unknown>> = {
  <B extends typeof BaseResolver>(base: B): B & ClassType<InstanceType<B> & T>;
  readonly [RESOLVER_TRAIT_TARGET]: 'resolver';
};

export const markResolverTrait = <Trait extends object>(trait: Trait) =>
  Object.assign(trait, { [PIERKO_RESOLVER_TRAIT]: true as const });

const isPierkoResolverTrait = (value: unknown): value is PierkoResolverTrait =>
  typeof value === 'function' && PIERKO_RESOLVER_TRAIT in value && value[PIERKO_RESOLVER_TRAIT] === true;

type ResolverTraitProps<Trait> = Trait extends PierkoResolverTrait<infer Props> ? Props : unknown;

type MergeResolverTraitProps<Traits extends ReadonlyArray<PierkoResolverTrait>> = Traits extends readonly [
  infer Head extends PierkoResolverTrait,
  ...infer Rest extends ReadonlyArray<PierkoResolverTrait>,
]
  ? ResolverTraitProps<Head> & MergeResolverTraitProps<Rest>
  : unknown;

export function Resolver<E extends PierkoEntity, const T extends ReadonlyArray<PierkoResolverTrait>>(
  entity: () => E,
  ...traits: T
): typeof BaseResolver & ClassType<BaseResolver & MergeResolverTraitProps<T>>;
export function Resolver<const T extends ReadonlyArray<PierkoResolverTrait>>(
  ...traits: T
): typeof BaseResolver & ClassType<BaseResolver & MergeResolverTraitProps<T>>;
export function Resolver(
  first?: (() => PierkoEntity) | PierkoResolverTrait,
  ...rest: ReadonlyArray<PierkoResolverTrait>
) {
  if (!first) {
    return BaseResolver;
  }

  if (!isPierkoResolverTrait(first)) {
    const entity = first;

    class EntityResolver extends BaseResolver {
      static override get entityName() {
        return camelCase(entity().name);
      }
    }

    Object.defineProperty(EntityResolver, 'name', {
      get: () => `${entity().name}Resolver`,
      configurable: true,
    });

    return pipe(EntityResolver, ...rest);
  }

  return pipe(BaseResolver, first, ...rest);
}

export type PierkoResolver = typeof BaseResolver;

export const isPierkoResolver = (Class: unknown): Class is PierkoResolver =>
  typeof Class === 'function' && PIERKO_RESOLVER in Class && Class[PIERKO_RESOLVER] === true;

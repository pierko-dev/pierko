import { camelCase, kebabCase } from 'change-case';
import type { ClassType } from 'type-graphql';

import { PierkoEntity } from '../entity/index.ts';
import { pipe } from '../utils/index.ts';

const PIERKO_RESOLVER = Symbol('pierko:resolver');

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

type ResolverTraitProps<Trait> = Trait extends PierkoResolverTrait<infer Props> ? Props : unknown;

type MergeResolverTraitProps<Traits extends ReadonlyArray<PierkoResolverTrait>> = Traits extends readonly [
  infer Head extends PierkoResolverTrait,
  ...infer Rest extends ReadonlyArray<PierkoResolverTrait>,
]
  ? ResolverTraitProps<Head> & MergeResolverTraitProps<Rest>
  : unknown;

export const Resolver = Object.assign(
  <const T extends ReadonlyArray<PierkoResolverTrait>>(...traits: T) =>
    pipe(BaseResolver, ...traits) as unknown as typeof BaseResolver & ClassType<BaseResolver & MergeResolverTraitProps<T>>,
  {
    For: <E extends PierkoEntity, const T extends ReadonlyArray<PierkoResolverTrait>>(entity: E, ...traits: T) => {
      class EntityResolver extends BaseResolver {
        static override get entityName() {
          return camelCase(entity.name);
        }
      }

      Object.defineProperty(EntityResolver, 'name', { value: `${entity.name}Resolver` });

      return pipe(EntityResolver as typeof BaseResolver, ...traits) as unknown as typeof BaseResolver &
        ClassType<BaseResolver & MergeResolverTraitProps<T>>;
    },
  },
);

export type PierkoResolver = typeof BaseResolver;

export const isPierkoResolver = (Class: unknown): Class is PierkoResolver =>
  typeof Class === 'function' && PIERKO_RESOLVER in Class && Class[PIERKO_RESOLVER] === true;

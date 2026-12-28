import type { Connection as RelayConnection } from 'graphql-relay';
import type { ClassType } from 'type-graphql';
import { BaseEntity as TypeOrmBaseEntity, PrimaryGeneratedColumn } from 'typeorm';

import type { PierkoObjectClass } from '../object/index.ts';
import { Node } from '../relay/index.ts';
import type { Awaitable } from '../types.ts';
import { pipe } from '../utils/index.ts';

const PIERKO_ENTITY = Symbol('pierko:entity');

export class BaseEntity extends TypeOrmBaseEntity implements Node {
  static [PIERKO_ENTITY] = true;

  @PrimaryGeneratedColumn('uuid')
  id!: string;
}

declare const ENTITY_TRAIT_TARGET: unique symbol;

export type PierkoEntityTrait<T = Record<string, unknown>> = {
  <B extends typeof BaseEntity>(base: B): B & ClassType<InstanceType<B> & T>;
  readonly [ENTITY_TRAIT_TARGET]: 'entity';
};

type AddedEntityProps<T extends BaseEntity> = {
  [K in Exclude<keyof T, keyof BaseEntity>]: T[K];
};

export const createEntityTrait = <T extends BaseEntity>(mixin: (BaseClass: typeof BaseEntity) => ClassType<T>) =>
  mixin as unknown as PierkoEntityTrait<AddedEntityProps<T>>;

type EntityTraitProps<Trait> = Trait extends PierkoEntityTrait<infer Props> ? Props : unknown;

type MergeEntityTraitProps<Traits extends ReadonlyArray<PierkoEntityTrait>> = Traits extends readonly [
  infer Head extends PierkoEntityTrait,
  ...infer Rest extends ReadonlyArray<PierkoEntityTrait>,
]
  ? EntityTraitProps<Head> & MergeEntityTraitProps<Rest>
  : unknown;

type EntityConnectionClass<TNode> = PierkoObjectClass<
  RelayConnection<TNode> & {
    totalCount?: number | null | (() => Awaitable<number | null | undefined>);
  }
>;

type WithConnection<B extends typeof BaseEntity> = B & {
  Connection: EntityConnectionClass<InstanceType<B>>;
};

const exposeConnection = <B extends typeof BaseEntity>(base: B) =>
  Object.assign(base, { Connection: undefined as unknown as EntityConnectionClass<InstanceType<B>> });

export const Entity = <const T extends ReadonlyArray<PierkoEntityTrait>>(...traits: T) =>
  exposeConnection(pipe(BaseEntity, ...traits)) as unknown as WithConnection<
    typeof BaseEntity & ClassType<BaseEntity & MergeEntityTraitProps<T>>
  >;

export type PierkoEntity = WithConnection<typeof BaseEntity>;

export const isPierkoEntity = (Class: unknown): Class is PierkoEntity =>
  typeof Class === 'function' && PIERKO_ENTITY in Class && Class[PIERKO_ENTITY] === true;

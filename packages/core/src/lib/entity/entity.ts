import type { ClassType } from 'type-graphql';
import { BaseEntity as TypeOrmBaseEntity, PrimaryGeneratedColumn } from 'typeorm';

import { Node } from '../relay/node.ts';
import { pipe } from '../utils/index.ts';

const PIERKO_ENTITY = Symbol('pierko:entity');
const systemEntityTraitClasses = new WeakSet<object>();
declare const ENTITY_TRAIT_TARGET: unique symbol;
declare const ENTITY_TRAIT_SYSTEM_KEYS: unique symbol;
declare const ENTITY_SYSTEM_KEYS: unique symbol;

export const isSystemEntityTraitClass = (target: object) => systemEntityTraitClasses.has(target);

export type EntityTraitSystemKeys<EntityInstance> = EntityInstance extends BaseEntity<infer SystemKeys> ? SystemKeys : never;

export class BaseEntity<SystemKeys extends PropertyKey = never> extends TypeOrmBaseEntity implements Node {
  static [PIERKO_ENTITY] = true;

  declare readonly [ENTITY_SYSTEM_KEYS]?: { readonly [Key in SystemKeys]: true };

  @PrimaryGeneratedColumn('uuid')
  id!: string;
}

export type EntityConstructor<AddedProps = unknown, SystemKeys extends PropertyKey = never> = typeof TypeOrmBaseEntity &
  Pick<typeof BaseEntity, keyof typeof BaseEntity> &
  ClassType<BaseEntity<SystemKeys> & AddedProps>;

export type PierkoEntity = EntityConstructor;

export type PierkoEntityTrait<AddedProps = Record<string, unknown>, SystemKeys extends PropertyKey = never> = {
  <Base extends PierkoEntity>(base: Base): Base & ClassType<InstanceType<Base> & AddedProps>;
  readonly [ENTITY_TRAIT_TARGET]: 'entity';
  readonly [ENTITY_TRAIT_SYSTEM_KEYS]: SystemKeys;
};

type AddedEntityProps<EntityInstance extends BaseEntity> = {
  [Key in Exclude<keyof EntityInstance, keyof BaseEntity>]: EntityInstance[Key];
};

/**
 * Creates a composable Entity trait whose `@Property`-decorated fields are treated as writable user fields
 * (included when deriving inputs via `WithFields(...)` / `PierkoInput.from(...)`).
 */
export const createEntityTrait = <EntityInstance extends BaseEntity>(
  mixin: (BaseClass: PierkoEntity) => ClassType<EntityInstance>,
) => mixin as unknown as PierkoEntityTrait<AddedEntityProps<EntityInstance>>;

/**
 * Creates a composable Entity trait whose added fields are system-managed (e.g. timestamps, soft-delete,
 * version columns) and therefore excluded automatically from `WithFields(...)` / `PierkoInput.from(...)`.
 */
export const createSystemEntityTrait = <EntityInstance extends BaseEntity>(
  mixin: (BaseClass: PierkoEntity) => ClassType<EntityInstance>,
) =>
  ((BaseClass: PierkoEntity) => {
    const Mixed = mixin(BaseClass);

    systemEntityTraitClasses.add(Mixed);

    return Mixed;
  }) as unknown as PierkoEntityTrait<AddedEntityProps<EntityInstance>, keyof AddedEntityProps<EntityInstance>>;

type EntityTraitProps<Trait> = Trait extends PierkoEntityTrait<infer Props, PropertyKey> ? Props : unknown;
type EntityTraitSystemKey<Trait> = Trait extends PierkoEntityTrait<Record<string, unknown>, infer Keys> ? Keys : never;

type MergeEntityTraitProps<Traits extends ReadonlyArray<PierkoEntityTrait<Record<string, unknown>, PropertyKey>>> =
  Traits extends readonly [
    infer Head extends PierkoEntityTrait<Record<string, unknown>, PropertyKey>,
    ...infer Rest extends ReadonlyArray<PierkoEntityTrait<Record<string, unknown>, PropertyKey>>,
  ]
    ? EntityTraitProps<Head> & MergeEntityTraitProps<Rest>
    : unknown;

type MergeEntityTraitSystemKeys<Traits extends ReadonlyArray<PierkoEntityTrait<Record<string, unknown>, PropertyKey>>> =
  EntityTraitSystemKey<Traits[number]>;

export const Entity = <const Traits extends ReadonlyArray<PierkoEntityTrait<Record<string, unknown>, PropertyKey>>>(
  ...traits: Traits
) =>
  pipe(BaseEntity, ...traits) as unknown as EntityConstructor<
    MergeEntityTraitProps<Traits>,
    MergeEntityTraitSystemKeys<Traits>
  >;

export const isPierkoEntity = (Class: unknown): Class is PierkoEntity =>
  typeof Class === 'function' && PIERKO_ENTITY in Class && Class[PIERKO_ENTITY] === true;

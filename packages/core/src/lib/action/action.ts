import { getProperties, type PropertyMetadata } from '../entity/property.ts';
import type { PierkoConnectionTotalCountOption, PierkoConnectionValue } from '../relay/index.ts';
import type { Awaitable } from '../types.ts';

import {
  ACTION_METADATA,
  type ActionMetadataConfig,
  type ActionMetadataPatch,
  type ActionReturnTypeFactory,
  type ActionReturnTypeRef,
  type ExtractActionReturn,
  mergeActionMetadata,
  PIERKO_ACTION,
} from './metadata.ts';

const PIERKO_ACTION_TRAIT = Symbol('pierko:action:trait');

declare const ACTION_TRAIT_TARGET: unique symbol;
declare const ACTION_TRAIT_FLAGS: unique symbol;
declare const ACTION_TRAIT_PROPS: unique symbol;
declare const ACTION_TRAIT_MODE: unique symbol;

export type ActionTraitMode = 'returning' | 'void';

export abstract class BaseAction<Result = void> {
  static readonly [PIERKO_ACTION] = true;
  static [ACTION_METADATA]: ActionMetadataConfig = {};

  abstract handle(): Awaitable<Result>;
}

export type ActionConstructor<Result = void, Props = unknown> = (abstract new () => BaseAction<Result> & Props) &
  Pick<typeof BaseAction, keyof typeof BaseAction>;

export type PierkoAction = ActionConstructor<unknown>;

export type PierkoActionTrait<
  Flags = unknown,
  Props = unknown,
  Mode extends ActionTraitMode = ActionTraitMode,
> = {
  <Base extends PierkoAction>(base: Base): Base;
  readonly [ACTION_TRAIT_TARGET]: 'action';
  readonly [ACTION_TRAIT_FLAGS]: Flags;
  readonly [ACTION_TRAIT_PROPS]: Props;
  readonly [ACTION_TRAIT_MODE]: (mode: Mode) => void;
};

type AnyActionTrait = PierkoActionTrait<unknown, unknown, never>;

type ActionTraitProps<Trait> = Trait extends PierkoActionTrait<unknown, infer Props, never> ? Props : unknown;

type MergeActionTraitProps<Traits extends ReadonlyArray<AnyActionTrait>> = Traits extends readonly [
  infer Head extends AnyActionTrait,
  ...infer Rest extends ReadonlyArray<AnyActionTrait>,
]
  ? ActionTraitProps<Head> & MergeActionTraitProps<Rest>
  : unknown;

type ConnectionFlag<Traits extends ReadonlyArray<AnyActionTrait>> = Extract<
  Traits[number],
  PierkoActionTrait<{ readonly connection: PierkoConnectionTotalCountOption | 'default' }, unknown, never>
>;

type ActionBaseResult<ReturnTypeRef extends ActionReturnTypeRef, Traits extends ReadonlyArray<AnyActionTrait>> = [
  ConnectionFlag<Traits>,
] extends [never]
  ? ExtractActionReturn<ReturnTypeRef>
  : ConnectionFlag<Traits> extends PierkoActionTrait<{ readonly connection: infer TotalCount }, unknown, never>
    ? TotalCount extends PierkoConnectionTotalCountOption
      ? PierkoConnectionValue<ExtractActionReturn<ReturnTypeRef>, TotalCount>
      : PierkoConnectionValue<ExtractActionReturn<ReturnTypeRef>, 'nullable'>
    : ExtractActionReturn<ReturnTypeRef>;

type ActionResult<ReturnTypeRef extends ActionReturnTypeRef, Traits extends ReadonlyArray<AnyActionTrait>> = [
  Extract<Traits[number], PierkoActionTrait<{ readonly nullable: true }, unknown, never>>,
] extends [never]
  ? ActionBaseResult<ReturnTypeRef, Traits>
  : ActionBaseResult<ReturnTypeRef, Traits> | null;

export type ActionCreationValidator = (ActionClass: PierkoAction) => void;

const actionCreationValidators = new Set<ActionCreationValidator>();

/**
 * Registers a fail-fast validator invoked right after `Action(...)` applies traits.
 */
export const registerActionCreationValidator = (validator: ActionCreationValidator) => {
  actionCreationValidators.add(validator);
};

export const markActionTrait = <Trait extends object>(trait: Trait) =>
  Object.assign(trait, { [PIERKO_ACTION_TRAIT]: true as const });

const isPierkoActionTrait = (value: unknown): value is AnyActionTrait =>
  typeof value === 'function' && PIERKO_ACTION_TRAIT in value && value[PIERKO_ACTION_TRAIT] === true;

const extendActionMetadata = (BaseClass: PierkoAction, patch: ActionMetadataPatch) => {
  abstract class ConfiguredAction extends BaseClass {
    static override [ACTION_METADATA] = mergeActionMetadata(BaseClass[ACTION_METADATA], patch);
  }

  return ConfiguredAction;
};

export const createActionTrait = <
  Flags = Record<never, never>,
  Props = unknown,
  Mode extends ActionTraitMode = ActionTraitMode,
>(
  patch: ActionMetadataPatch,
) =>
  markActionTrait((BaseClass: PierkoAction) => extendActionMetadata(BaseClass, patch)) as unknown as PierkoActionTrait<
    Flags,
    Props,
    Mode
  >;

export const createActionMixin = <
  Flags = Record<never, never>,
  Props = unknown,
  Mode extends ActionTraitMode = ActionTraitMode,
>(
  mixin: (BaseClass: PierkoAction) => PierkoAction,
) => markActionTrait(mixin) as unknown as PierkoActionTrait<Flags, Props, Mode>;

const applyActionTraits = <Result, const Traits extends ReadonlyArray<AnyActionTrait>>(
  BaseClass: ActionConstructor<Result>,
  traits: Traits,
) => {
  const ConfiguredAction = traits.reduce<PierkoAction>((acc, trait) => trait(acc), BaseClass);

  for (const validator of actionCreationValidators) {
    validator(ConfiguredAction);
  }

  return ConfiguredAction as ActionConstructor<Result, MergeActionTraitProps<Traits>>;
};

export function Action<
  ReturnTypeRef extends ActionReturnTypeRef,
  const Traits extends ReadonlyArray<PierkoActionTrait<unknown, unknown, 'returning'>>,
>(
  returnType: () => ReturnTypeRef,
  ...traits: Traits
): ActionConstructor<ActionResult<ReturnTypeRef, Traits>, MergeActionTraitProps<Traits>>;
export function Action<const Traits extends ReadonlyArray<PierkoActionTrait<unknown, unknown, 'void'>>>(
  ...traits: Traits
): ActionConstructor<void, MergeActionTraitProps<Traits>>;
export function Action(first?: ActionReturnTypeFactory | AnyActionTrait, ...rest: ReadonlyArray<AnyActionTrait>) {
  if (!first) {
    return BaseAction;
  }

  if (!isPierkoActionTrait(first)) {
    const returnType = first;

    abstract class ReturningBaseAction extends BaseAction<unknown> {
      static override [ACTION_METADATA] = mergeActionMetadata(BaseAction[ACTION_METADATA], { returnType });
    }

    return applyActionTraits(ReturningBaseAction, rest);
  }

  return applyActionTraits(BaseAction, [first, ...rest]);
}

export const isPierkoAction = (Class: unknown): Class is PierkoAction =>
  typeof Class === 'function' && PIERKO_ACTION in Class && Class[PIERKO_ACTION] === true;

export const getActionProperties = (ActionClass: PierkoAction): ReadonlyArray<PropertyMetadata> =>
  getProperties(ActionClass);

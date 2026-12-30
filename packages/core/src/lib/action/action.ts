import { getProperties, type PropertyMetadata } from '../entity/property.ts';
import type { PierkoConnectionTotalCountOption, PierkoConnectionValue } from '../relay/index.ts';
import type { Awaitable } from '../types.ts';

import {
  ACTION_METADATA,
  type ActionMetadataConfig,
  type ActionMetadataPatch,
  type ActionReturnTypeRef,
  type ExtractActionReturn,
  mergeActionMetadata,
  PIERKO_ACTION,
} from './metadata.ts';

declare const ACTION_TRAIT_TARGET: unique symbol;
declare const ACTION_TRAIT_FLAGS: unique symbol;
declare const ACTION_TRAIT_PROPS: unique symbol;

export abstract class BaseAction<Result = void> {
  static readonly [PIERKO_ACTION] = true;
  static [ACTION_METADATA]: ActionMetadataConfig = {};

  abstract handle(): Awaitable<Result>;
}

export type ActionConstructor<Result = void, Props = unknown> = (abstract new () => BaseAction<Result> & Props) &
  Pick<typeof BaseAction, keyof typeof BaseAction>;

export type PierkoAction = ActionConstructor<unknown>;

export type PierkoActionTrait<Flags = unknown, Props = unknown> = {
  <Base extends PierkoAction>(base: Base): Base;
  readonly [ACTION_TRAIT_TARGET]: 'action';
  readonly [ACTION_TRAIT_FLAGS]: Flags;
  readonly [ACTION_TRAIT_PROPS]: Props;
};

type ActionTraitProps<Trait> = Trait extends PierkoActionTrait<unknown, infer Props> ? Props : unknown;

type MergeActionTraitProps<Traits extends ReadonlyArray<PierkoActionTrait>> = Traits extends readonly [
  infer Head extends PierkoActionTrait,
  ...infer Rest extends ReadonlyArray<PierkoActionTrait>,
]
  ? ActionTraitProps<Head> & MergeActionTraitProps<Rest>
  : unknown;

type ConnectionFlag<Traits extends ReadonlyArray<PierkoActionTrait>> = Extract<
  Traits[number],
  PierkoActionTrait<{ readonly connection: PierkoConnectionTotalCountOption | 'default' }>
>;

type ActionBaseResult<ReturnTypeRef extends ActionReturnTypeRef, Traits extends ReadonlyArray<PierkoActionTrait>> = [
  ConnectionFlag<Traits>,
] extends [never]
  ? ExtractActionReturn<ReturnTypeRef>
  : ConnectionFlag<Traits> extends PierkoActionTrait<{ readonly connection: infer TotalCount }>
    ? TotalCount extends PierkoConnectionTotalCountOption
      ? PierkoConnectionValue<ExtractActionReturn<ReturnTypeRef>, TotalCount>
      : PierkoConnectionValue<ExtractActionReturn<ReturnTypeRef>, 'nullable'>
    : ExtractActionReturn<ReturnTypeRef>;

type ActionResult<ReturnTypeRef extends ActionReturnTypeRef, Traits extends ReadonlyArray<PierkoActionTrait>> = [
  Extract<Traits[number], PierkoActionTrait<{ readonly nullable: true }>>,
] extends [never]
  ? ActionBaseResult<ReturnTypeRef, Traits>
  : ActionBaseResult<ReturnTypeRef, Traits> | null;

export type ActionCreationValidator = (ActionClass: PierkoAction) => void;

const actionCreationValidators = new Set<ActionCreationValidator>();

/**
 * Registers a fail-fast validator invoked right after `Action(...)` / `Action.Returning(...)` applies traits.
 */
export const registerActionCreationValidator = (validator: ActionCreationValidator) => {
  actionCreationValidators.add(validator);
};

const extendActionMetadata = (BaseClass: PierkoAction, patch: ActionMetadataPatch) => {
  abstract class ConfiguredAction extends BaseClass {
    static override [ACTION_METADATA] = mergeActionMetadata(BaseClass[ACTION_METADATA], patch);
  }

  return ConfiguredAction;
};

export const createActionTrait = <Flags = Record<never, never>, Props = unknown>(patch: ActionMetadataPatch) =>
  ((BaseClass: PierkoAction) => extendActionMetadata(BaseClass, patch)) as unknown as PierkoActionTrait<Flags, Props>;

export const createActionMixin = <Flags = Record<never, never>, Props = unknown>(
  mixin: (BaseClass: PierkoAction) => PierkoAction,
) => mixin as unknown as PierkoActionTrait<Flags, Props>;

const applyActionTraits = <Result, const Traits extends ReadonlyArray<PierkoActionTrait>>(
  BaseClass: ActionConstructor<Result>,
  traits: Traits,
) => {
  const ConfiguredAction = traits.reduce<PierkoAction>((acc, trait) => trait(acc), BaseClass);

  for (const validator of actionCreationValidators) {
    validator(ConfiguredAction);
  }

  return ConfiguredAction as ActionConstructor<Result, MergeActionTraitProps<Traits>>;
};

export interface ActionFactory {
  <const Traits extends ReadonlyArray<PierkoActionTrait>>(
    ...traits: Traits
  ): ActionConstructor<void, MergeActionTraitProps<Traits>>;
  Returning: <ReturnTypeRef extends ActionReturnTypeRef, const Traits extends ReadonlyArray<PierkoActionTrait>>(
    returnType: () => ReturnTypeRef,
    ...traits: Traits
  ) => ActionConstructor<ActionResult<ReturnTypeRef, Traits>, MergeActionTraitProps<Traits>>;
}

const createVoidAction = <const Traits extends ReadonlyArray<PierkoActionTrait>>(...traits: Traits) =>
  applyActionTraits<void, Traits>(BaseAction, traits);

const createReturningAction = <
  ReturnTypeRef extends ActionReturnTypeRef,
  const Traits extends ReadonlyArray<PierkoActionTrait>,
>(
  returnType: () => ReturnTypeRef,
  ...traits: Traits
) => {
  abstract class ReturningBaseAction extends BaseAction<ActionResult<ReturnTypeRef, Traits>> {
    static override [ACTION_METADATA] = mergeActionMetadata(BaseAction[ACTION_METADATA], { returnType });
  }

  return applyActionTraits(ReturningBaseAction, traits);
};

export const Action: ActionFactory = Object.assign(createVoidAction, {
  Returning: createReturningAction,
});

export const isPierkoAction = (Class: unknown): Class is PierkoAction =>
  typeof Class === 'function' && PIERKO_ACTION in Class && Class[PIERKO_ACTION] === true;

export const getActionProperties = (ActionClass: PierkoAction): ReadonlyArray<PropertyMetadata> =>
  getProperties(ActionClass);

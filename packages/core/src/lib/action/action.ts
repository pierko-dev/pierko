import type { StatusCode } from 'hono/utils/http-status';

import type { Awaitable } from '../types.ts';

import {
  ACTION_METADATA,
  ACTION_RUNTIME_STATUS_CODE,
  type ActionMetadataConfig,
  type ActionReturnTypeRef,
  type ExtractActionReturn,
  getActionMetadata,
  isContentlessStatusCode,
  mergeActionMetadata,
  PIERKO_ACTION,
} from './metadata.ts';

declare const ACTION_TRAIT_TARGET: unique symbol;
declare const ACTION_TRAIT_FLAGS: unique symbol;

export abstract class BaseAction<TResult = void> {
  static readonly [PIERKO_ACTION] = true;
  static [ACTION_METADATA]: ActionMetadataConfig = {};

  [ACTION_RUNTIME_STATUS_CODE]?: StatusCode;

  /**
   * Overrides the HTTP status code for this request at runtime.
   */
  protected setStatusCode(code: StatusCode) {
    const metadata = getActionMetadata(this.constructor as PierkoAction);

    if (metadata.returnType && isContentlessStatusCode(code)) {
      throw new Error(
        `Action "${this.constructor.name}" declares a return type with Action.Returning(...) and cannot use contentless status code ${code}.`,
      );
    }

    this[ACTION_RUNTIME_STATUS_CODE] = code;

    return this;
  }

  abstract handle(): Awaitable<TResult>;
}

export type ActionConstructor<TResult = void> = (abstract new () => BaseAction<TResult>) &
  Pick<typeof BaseAction, keyof typeof BaseAction>;

export type PierkoAction = ActionConstructor<unknown>;

export type PierkoActionTrait<Flags = unknown> = {
  <B extends PierkoAction>(base: B): B;
  readonly [ACTION_TRAIT_TARGET]: 'action';
  readonly [ACTION_TRAIT_FLAGS]: Flags;
};

type ActionResult<R extends ActionReturnTypeRef, T extends ReadonlyArray<PierkoActionTrait>> = [
  Extract<T[number], PierkoActionTrait<{ readonly nullable: true }>>,
] extends [never]
  ? ExtractActionReturn<R>
  : ExtractActionReturn<R> | null;

const extendActionMetadata = (BaseClass: PierkoAction, patch: Partial<ActionMetadataConfig>) => {
  abstract class ConfiguredAction extends BaseClass {
    static override [ACTION_METADATA] = mergeActionMetadata(BaseClass[ACTION_METADATA], patch);
  }

  return ConfiguredAction;
};

export const createActionTrait = <Flags = Record<never, never>>(patch: Partial<ActionMetadataConfig>) =>
  ((BaseClass: PierkoAction) => extendActionMetadata(BaseClass, patch)) as unknown as PierkoActionTrait<Flags>;

const applyActionTraits = <B extends PierkoAction>(Base: B, traits: ReadonlyArray<PierkoActionTrait>) =>
  traits.reduce<PierkoAction>((acc, trait) => trait(acc), Base) as B;

export interface ActionFactory {
  <const T extends ReadonlyArray<PierkoActionTrait>>(...traits: T): ActionConstructor<void>;
  Returning: <R extends ActionReturnTypeRef, const T extends ReadonlyArray<PierkoActionTrait>>(
    returnType: () => R,
    ...traits: T
  ) => ActionConstructor<ActionResult<R, T>>;
}

const createVoidAction = <const T extends ReadonlyArray<PierkoActionTrait>>(...traits: T) =>
  applyActionTraits(BaseAction, traits);

const createReturningAction = <R extends ActionReturnTypeRef, const T extends ReadonlyArray<PierkoActionTrait>>(
  returnType: () => R,
  ...traits: T
) => {
  abstract class ReturningBaseAction extends BaseAction<ActionResult<R, T>> {
    static override [ACTION_METADATA] = mergeActionMetadata(BaseAction[ACTION_METADATA], { returnType });
  }

  const ConfiguredAction = applyActionTraits(ReturningBaseAction, traits);
  const { statusCode } = ConfiguredAction[ACTION_METADATA];

  if (statusCode !== undefined && isContentlessStatusCode(statusCode)) {
    throw new Error(`Action.Returning(...) cannot be combined with contentless status code ${statusCode}.`);
  }

  return ConfiguredAction;
};

export const Action: ActionFactory = Object.assign(createVoidAction, {
  Returning: createReturningAction,
});

export const isPierkoAction = (Class: unknown): Class is PierkoAction =>
  typeof Class === 'function' && PIERKO_ACTION in Class && Class[PIERKO_ACTION] === true;

export const getActionStatusCode = (action: BaseAction<unknown>, defaultStatusCode?: StatusCode) => {
  if (action[ACTION_RUNTIME_STATUS_CODE] !== undefined) {
    return action[ACTION_RUNTIME_STATUS_CODE];
  }

  const metadata = getActionMetadata(action.constructor as PierkoAction);

  if (metadata.hasExplicitStatusCode) {
    return metadata.statusCode;
  }

  return defaultStatusCode ?? metadata.statusCode;
};

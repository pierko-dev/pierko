import type { PierkoEntity } from '../entity/index.ts';
import type { PierkoObject } from '../object/index.ts';
import type { PierkoConnectionClass, PierkoConnectionValue } from '../relay/index.ts';
import type { PierkoGuard } from '../traits/guards.ts';
import type { PierkoTransport } from '../types.ts';

export const PIERKO_ACTION = Symbol('pierko:action');
export const ACTION_METADATA = Symbol('pierko:action:metadata');

export const DEFAULT_ACTION_TRANSPORTS = ['rest', 'graphql'] as const satisfies ReadonlyArray<PierkoTransport>;

export type ActionReturnClass = typeof PierkoObject | PierkoEntity | PierkoConnectionClass<unknown, 'nullable'>;
export type ActionReturnTypeRef = ActionReturnClass | readonly [ActionReturnClass];
export type ActionReturnTypeFactory = () => ActionReturnTypeRef;

export type ExtractActionReturn<ReturnTypeRef extends ActionReturnTypeRef> = ReturnTypeRef extends readonly [
  infer ReturnClass extends ActionReturnClass,
]
  ? Array<InstanceType<ReturnClass>>
  : ReturnTypeRef extends PierkoConnectionClass<infer Node, infer TotalCount>
    ? PierkoConnectionValue<Node, TotalCount>
    : ReturnTypeRef extends ActionReturnClass
      ? InstanceType<ReturnTypeRef>
      : never;

/**
 * Core cross-transport action metadata interface. Built-in transport/feature traits and third-party
 * traits augment this interface via declaration merging to attach typed trait-specific configuration.
 */
export interface ActionMetadataConfig {
  returnType?: ActionReturnTypeFactory;
  transports?: ReadonlyArray<PierkoTransport>;
  addedTransports?: ReadonlyArray<PierkoTransport>;
  guards?: ReadonlyArray<PierkoGuard>;
}

export type ActionMetadataPatch =
  | Partial<ActionMetadataConfig>
  | ((current: ActionMetadataConfig) => Partial<ActionMetadataConfig>);

type RequiredActionMetadataKeys = 'addedTransports' | 'guards' | 'transports';

export type ResolvedActionMetadata = Omit<ActionMetadataConfig, RequiredActionMetadataKeys> &
  Required<Pick<ActionMetadataConfig, RequiredActionMetadataKeys>> & {
    hasExplicitTransports: boolean;
  };

export type ValidateActionOptions = {
  /** Declared flat input field names on the action class (e.g. collected from `@Property` metadata). */
  fields?: ReadonlyArray<string>;
};

export type ActionValidator = (context: {
  actionName: string;
  metadata: ResolvedActionMetadata;
  declaredFields?: ReadonlySet<string>;
}) => void;

export type ActionMetadataHolder = {
  readonly name: string;
  readonly [PIERKO_ACTION]: true;
  readonly [ACTION_METADATA]: ActionMetadataConfig;
};

const EMPTY_GUARDS = [] satisfies ReadonlyArray<PierkoGuard>;
const EMPTY_TRANSPORTS = [] satisfies ReadonlyArray<PierkoTransport>;
const actionValidators = new Set<ActionValidator>();

/**
 * Returns the deduplicated list of `addedTransports` with `transport` appended.
 */
export const appendActionTransport = (current: ActionMetadataConfig, transport: PierkoTransport) =>
  current.addedTransports?.includes(transport)
    ? current.addedTransports
    : [...(current.addedTransports ?? EMPTY_TRANSPORTS), transport];

/**
 * Registers a validator invoked by `validateAction(...)` so traits can validate their own metadata.
 */
export const registerActionValidator = (validator: ActionValidator) => {
  actionValidators.add(validator);
};

export const mergeActionMetadata = (base: ActionMetadataConfig, patch: ActionMetadataPatch): ActionMetadataConfig => {
  const resolved = typeof patch === 'function' ? patch(base) : patch;

  return { ...base, ...resolved };
};

export const getActionMetadata = (ActionClass: ActionMetadataHolder): ResolvedActionMetadata => {
  const { [ACTION_METADATA]: base = {} } = ActionClass;

  return {
    ...base,
    transports: base.transports ?? DEFAULT_ACTION_TRANSPORTS,
    addedTransports: base.addedTransports ?? EMPTY_TRANSPORTS,
    hasExplicitTransports: base.transports !== undefined,
    guards: base.guards ?? EMPTY_GUARDS,
  };
};

export const validateAction = (ActionClass: ActionMetadataHolder, options: ValidateActionOptions = {}) => {
  const actionName = ActionClass.name || '<anonymous Action>';
  const metadata = getActionMetadata(ActionClass);

  // Actions must be exposed on at least one transport.
  if (metadata.transports.length === 0) {
    throw new Error(`Action "${actionName}" must enable at least one transport ("rest" or "graphql").`);
  }

  const declaredFields = options.fields ? new Set(options.fields) : undefined;

  for (const validator of actionValidators) {
    validator({ actionName, metadata, declaredFields });
  }

  return metadata;
};

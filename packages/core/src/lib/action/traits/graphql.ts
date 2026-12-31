import type { OperationType } from '../../types.ts';
import { type ActionTraitMode, createActionTrait } from '../action.ts';
import { appendActionTransport, registerActionValidator } from '../metadata.ts';

export type WithGraphQLInputOptions = {
  /** Override the generated GraphQL `@InputType` name (default: `${pascalCase(fieldName)}Input`). */
  name?: string;
  /** Override the GraphQL argument name (default: `'input'`). */
  argName?: string;
  /**
   * Fields to expose as separate top-level GraphQL arguments outside `input`,
   * or `'pathParams'` to lift all REST path-bound parameters (e.g. `:id`).
   */
  separate?: ReadonlyArray<string> | 'pathParams';
  /** Override nullability of the generated `input` argument itself. */
  nullable?: boolean;
};

export type ActionGraphQLInputConfig = false | WithGraphQLInputOptions;

export type WithGraphQLOptions = {
  /** GraphQL operation type (`'query'` or `'mutation'`; same as `WithOperation(...)`). */
  operation?: OperationType;
  /** GraphQL argument wrapping (`false` for flat args, or `{ name, argName, separate, nullable }`; same as `WithGraphQLInput(...)`). */
  input?: ActionGraphQLInputConfig;
  /** GraphQL field name override (same as `WithSchemaName(...)`). */
  name?: string;
  /** Default return value in GraphQL schema metadata (same as `WithDefaultValue(...)`). */
  defaultValue?: unknown;
};

declare module '../metadata.ts' {
  interface ActionMetadataConfig {
    operation?: OperationType;
    graphqlInput?: ActionGraphQLInputConfig;
  }
}

registerActionValidator(({ actionName, declaredFields, metadata }) => {
  if (!declaredFields || !metadata.graphqlInput || !Array.isArray(metadata.graphqlInput.separate)) {
    return;
  }

  for (const field of metadata.graphqlInput.separate) {
    if (!declaredFields.has(field)) {
      throw new Error(
        `Action "${actionName}" configures a separate GraphQL arg "${field}", but no matching input field "${field}" is declared.`,
      );
    }
  }
});

type WithGraphQLMode<Options> = Options extends { readonly defaultValue: unknown }
  ? undefined extends Options['defaultValue']
    ? ActionTraitMode
    : 'returning'
  : ActionTraitMode;

/**
 * Configures GraphQL operation (`operation`), argument wrapping (`input`), field `name`,
 * and `defaultValue` in a single trait, and automatically opts the action into the `'graphql'`
 * transport (unless explicitly overridden by `WithTransports`).
 */
export const WithGraphQL = <const Options extends WithGraphQLOptions = Record<never, never>>({
  defaultValue,
  input,
  name,
  operation,
}: Options = {} as Options) =>
  createActionTrait<Record<never, never>, unknown, WithGraphQLMode<Options>>((current) => ({
    operation: operation ?? current.operation,
    graphqlInput: input !== undefined ? input : current.graphqlInput,
    schemaName: name ?? current.schemaName,
    defaultValue: defaultValue !== undefined ? defaultValue : current.defaultValue,
    addedTransports: appendActionTransport(current, 'graphql'),
  }));

/**
 * Overrides GraphQL argument style for this Action (REST bindings are unaffected)
 * and automatically opts the action into the `'graphql'` transport:
 * - `WithGraphQLInput()` - wraps `@Property` fields into a single `input: <FieldName>Input!` argument.
 * - `WithGraphQLInput(false)` - exposes `@Property` fields as flat GraphQL arguments (opts out of global `'mutations'` / `'input'` defaults).
 * - `WithGraphQLInput({ name, argName, separate, nullable })` - customizes the generated input type or lifts specific/path args outside `input`.
 */
export const WithGraphQLInput = (options: ActionGraphQLInputConfig = {}) =>
  createActionTrait((current) => ({
    graphqlInput: options,
    addedTransports: appendActionTransport(current, 'graphql'),
  }));

/**
 * Explicitly configures the GraphQL operation type (`'query'` or `'mutation'`)
 * and automatically opts the action into the `'graphql'` transport.
 * When omitted, Pierko infers the operation from the action's REST method and naming conventions.
 */
export const WithOperation = (operation: OperationType) =>
  createActionTrait((current) => ({
    operation,
    addedTransports: appendActionTransport(current, 'graphql'),
  }));

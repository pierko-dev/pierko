import type { OperationType } from '../../types.ts';
import { createActionTrait } from '../action.ts';
import { registerActionValidator } from '../metadata.ts';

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

/**
 * Overrides GraphQL argument style for this Action (REST bindings are unaffected):
 * - `WithGraphQLInput()` — wraps `@Property` fields into a single `input: <FieldName>Input!` argument.
 * - `WithGraphQLInput(false)` — exposes `@Property` fields as flat GraphQL arguments (opts out of global `'mutations'` / `'input'` defaults).
 * - `WithGraphQLInput({ name, argName, separate, nullable })` — customizes the generated input type or lifts specific/path args outside `input`.
 */
export const WithGraphQLInput = (options: false | WithGraphQLInputOptions = {}) =>
  createActionTrait({ graphqlInput: options });

/**
 * Explicitly configures the GraphQL operation type (`'query'` or `'mutation'`).
 * When omitted, Pierko infers the operation from the action's REST method and naming conventions.
 */
export const WithOperation = (operation: OperationType) => createActionTrait({ operation });

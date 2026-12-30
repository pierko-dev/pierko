import { createActionTrait } from '../action.ts';

declare module '../metadata.ts' {
  interface ActionMetadataConfig {
    nullable?: boolean;
    description?: string;
    deprecationReason?: string;
    schemaName?: string;
    defaultValue?: unknown;
  }
}

/**
 * Marks the action's return value as nullable in schema metadata and allows `handle()` to return `null`.
 */
export const WithNullable = () => createActionTrait<{ readonly nullable: true }>({ nullable: true });

/**
 * Marks the action as deprecated with a human-readable reason (exposed in GraphQL/OpenAPI metadata).
 */
export const WithDeprecated = (deprecationReason: string) => createActionTrait({ deprecationReason });

/**
 * Overrides the exposed schema/operation name (e.g. GraphQL field name).
 */
export const WithSchemaName = (schemaName: string) => createActionTrait({ schemaName });

/**
 * Attaches a human-readable description to the action (exposed in GraphQL/OpenAPI metadata).
 */
export const WithDescription = (description: string) => createActionTrait({ description });

/**
 * Configures a default return value in GraphQL schema metadata.
 */
export const WithDefaultValue = (defaultValue: unknown) => createActionTrait({ defaultValue });

import 'reflect-metadata';

export {
  Action,
  BaseAction,
  createActionTrait,
  getActionMetadata,
  registerActionValidator,
  validateAction,
  type ActionConstructor,
  type ActionMetadataConfig,
  type ActionMetadataPatch,
  type ActionTraitMode,
  type ActionValidator,
  type BackwardConnectionArgsProps,
  type ConnectionActionHelpers,
  type ConnectionPaginationDirection,
  type ConnectionPaginationInputOption,
  type FieldValidationError,
  type ForwardConnectionArgsProps,
  type FullConnectionArgsProps,
  type PierkoAction,
  type PierkoActionTrait,
  type ResolvedActionMetadata,
  type StatusCodeActionHelpers,
  type ValidateActionOptions,
  type WithGraphQLInputOptions,
} from './lib/action/index.ts';
export * from './lib/action/traits/index.ts';
export type {
  PierkoConventionsOptions,
  PierkoDefaultsOptions,
  PierkoDefaultStatusCodes,
} from './lib/config.ts';
export { db, type PierkoDatabaseOptions, type PierkoDb } from './lib/database.ts';
export {
  BaseEntity,
  createEntityTrait,
  createSystemEntityTrait,
  Entity,
  Property,
  type EntityConstructor,
  type FieldSelectionOptions,
  type FieldSource,
  type PierkoArrayColumnStrategy,
  type PierkoDefaultColumnTypes,
  type PierkoEntity,
  type PierkoEntityTrait,
  type PropertyOptions,
} from './lib/entity/index.ts';
export * from './lib/entity/traits/index.ts';
export * from './lib/errors.ts';
export { PierkoInput, type PierkoInputClass } from './lib/input/index.ts';
export { createPierkoApp, pierko, type PierkoInstance, type PierkoOptions } from './lib/main.ts';
export { PierkoObject, type PierkoObjectClass } from './lib/object/index.ts';
export * from './lib/relay/index.ts';
export { BaseResolver, Resolver, type PierkoResolver } from './lib/resolver/index.ts';
export * from './lib/traits/index.ts';
export type {
  PierkoGraphQlArgsStyle,
  PierkoGraphQlInputStyle,
  PierkoGraphQlOptions,
  PierkoRestErrorHandler,
  PierkoRestOptions,
  PierkoRouterOptions,
} from './lib/router/index.ts';
export type { Awaitable, HttpMethod, OperationType, PierkoTransport } from './lib/types.ts';

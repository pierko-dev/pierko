import 'reflect-metadata';

export {
  Action,
  BaseAction,
  createActionTrait,
  getActionMetadata,
  validateAction,
  type ActionConstructor,
  type ActionMetadataConfig,
  type FieldValidationError,
  type PierkoAction,
  type PierkoActionTrait,
  type ResolvedActionMetadata,
  type RestBinding,
  type RestFieldBinding,
  type ValidateActionOptions,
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
  Entity,
  Property,
  type PierkoArrayColumnStrategy,
  type PierkoDefaultColumnTypes,
  type PierkoEntity,
  type PierkoEntityTrait,
  type PropertyOptions,
} from './lib/entity/index.ts';
export * from './lib/entity/traits/index.ts';
export * from './lib/errors.ts';
export { createPierkoApp, pierko, type PierkoInstance, type PierkoOptions } from './lib/main.ts';
export { PierkoObject, type PierkoObjectClass } from './lib/object/index.ts';
export * from './lib/relay/index.ts';
export { BaseResolver, Resolver, type PierkoResolver } from './lib/resolver/index.ts';
export * from './lib/traits/index.ts';
export type {
  PierkoGraphQlOptions,
  PierkoRestErrorHandler,
  PierkoRestOptions,
  PierkoRouterOptions,
} from './lib/router/index.ts';
export type { Awaitable, HttpMethod, OperationType, PierkoTransport } from './lib/types.ts';

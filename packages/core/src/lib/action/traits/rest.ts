import { kebabCase } from 'change-case';

import { createActionTrait } from '../action.ts';

type FieldMappingArgs = [mapping: Record<string, string>] | Array<string>;

const isRecordMapping = (args: FieldMappingArgs): args is [Record<string, string>] =>
  args.length === 1 && typeof args[0] === 'object' && args[0] !== null;

const normalizeFieldMapping = (
  args: FieldMappingArgs,
  defaultTransform: (field: string) => string = (field) => field,
) =>
  isRecordMapping(args)
    ? Object.fromEntries(Object.entries(args[0]))
    : Object.fromEntries(args.map((field) => [field, defaultTransform(field)]));

/**
 * Explicitly binds flat input fields to REST route path parameters.
 * Useful when a field name differs from the `:param` name in the route template.
 */
export const WithPathParams = (...args: FieldMappingArgs) =>
  createActionTrait({ rest: { path: normalizeFieldMapping(args) } });

/**
 * Explicitly binds flat input fields to REST query parameters
 * (e.g. a query parameter on a `POST`/`PUT`/`PATCH` action, or renaming a query param).
 */
export const WithQuery = (...args: FieldMappingArgs) =>
  createActionTrait({ rest: { query: normalizeFieldMapping(args) } });

/**
 * Explicitly binds flat input fields to HTTP request headers.
 * When passed field names, header names default to lowercase kebab-case (e.g. `idempotencyKey` -> `idempotency-key`).
 */
export const WithHeaders = (...args: FieldMappingArgs) =>
  createActionTrait({
    rest: {
      headers: normalizeFieldMapping(args, (field) => kebabCase(field)),
    },
  });

/**
 * Explicitly binds flat input fields to individual JSON request body properties.
 */
export const WithBody = (...args: FieldMappingArgs) =>
  createActionTrait({ rest: { body: normalizeFieldMapping(args) } });

/**
 * Binds a single flat input field to receive the entire parsed JSON request body.
 */
export const WithFullBody = (field: string) => createActionTrait({ rest: { fullBody: field } });

import { getProperties, type PropertyMetadata } from '../entity/property.ts';
import { BadRequestError } from '../errors.ts';
import { isPierkoInput } from '../input/input.ts';
import { isPierkoObject } from '../object/object.ts';

import { getActionProperties, type PierkoAction } from './action.ts';

export type FieldValidationError = {
  field: string;
  message: string;
};

type CoerceResult = { ok: true; value: unknown } | { ok: false; errors: Array<FieldValidationError> };

const fail = (field: string, message: string): CoerceResult => ({ ok: false, errors: [{ field, message }] });

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const coerceScalar = (field: string, expectedType: unknown, value: unknown): CoerceResult => {
  if (expectedType === String) {
    if (typeof value === 'string') {
      return { ok: true, value };
    }

    return fail(field, `Expected string for "${field}".`);
  }

  if (expectedType === Number) {
    if (typeof value === 'number' && Number.isFinite(value)) {
      return { ok: true, value };
    }

    if (typeof value === 'string' && value.trim() !== '') {
      const parsed = Number(value);

      if (Number.isFinite(parsed)) {
        return { ok: true, value: parsed };
      }
    }

    return fail(field, `Expected number for "${field}".`);
  }

  if (expectedType === Boolean) {
    if (typeof value === 'boolean') {
      return { ok: true, value };
    }

    if (typeof value === 'string') {
      const normalized = value.trim().toLowerCase();

      if (normalized === 'true' || normalized === '1') {
        return { ok: true, value: true };
      }

      if (normalized === 'false' || normalized === '0') {
        return { ok: true, value: false };
      }
    }

    return fail(field, `Expected boolean for "${field}".`);
  }

  if (expectedType === Date) {
    if (value instanceof Date && !Number.isNaN(value.getTime())) {
      return { ok: true, value };
    }

    if (typeof value === 'string' || typeof value === 'number') {
      const parsed = new Date(value);

      if (!Number.isNaN(parsed.getTime())) {
        return { ok: true, value: parsed };
      }
    }

    return fail(field, `Expected valid Date for "${field}".`);
  }

  // Nested PierkoInput or PierkoObject DTO
  if (isPierkoInput(expectedType) || isPierkoObject(expectedType)) {
    if (!isRecord(value)) {
      return fail(field, `Expected object for "${field}".`);
    }

    const nestedErrors: Array<FieldValidationError> = [];
    const instance = new (expectedType as unknown as new () => Record<string, unknown>)();
    const nestedProps = getProperties(expectedType);

    if (nestedProps.length === 0) {
      Object.assign(instance, value);
      return { ok: true, value: instance };
    }

    hydrateProperties(instance, nestedProps, value, nestedErrors, `${field}.`);

    if (nestedErrors.length > 0) {
      return { ok: false, errors: nestedErrors };
    }

    return { ok: true, value: instance };
  }

  // Fallback for custom classes / GraphQL scalars (e.g. Int, Float, ID)
  if (expectedType && typeof expectedType === 'object' && 'name' in expectedType) {
    const scalarName = expectedType.name;

    if (scalarName === 'Int') {
      const result = coerceScalar(field, Number, value);

      if (result.ok && Number.isInteger(result.value)) {
        return result;
      }

      return fail(field, `Expected integer for "${field}".`);
    }

    if (scalarName === 'Float') {
      return coerceScalar(field, Number, value);
    }

    if (scalarName === 'ID') {
      if (typeof value === 'string') {
        return { ok: true, value };
      }

      if (typeof value === 'number' && Number.isInteger(value)) {
        return { ok: true, value: String(value) };
      }

      return fail(field, `Expected ID (string or integer) for "${field}".`);
    }
  }

  return { ok: true, value };
};

const coerceValue = (field: string, expectedType: unknown, value: unknown): CoerceResult => {
  if (Array.isArray(expectedType)) {
    const itemType = expectedType[0];
    const items = Array.isArray(value) ? value : [value];
    const coerced: Array<unknown> = [];
    const itemErrors: Array<FieldValidationError> = [];

    for (const [index, item] of items.entries()) {
      const result = coerceScalar(`${field}[${index}]`, itemType, item);

      if (!result.ok) {
        itemErrors.push(...result.errors);
        continue;
      }

      coerced.push(result.value);
    }

    if (itemErrors.length > 0) {
      return { ok: false, errors: itemErrors };
    }

    return { ok: true, value: coerced };
  }

  return coerceScalar(field, expectedType, value);
};

const hydrateProperties = (
  instance: Record<string, unknown>,
  properties: ReadonlyArray<PropertyMetadata>,
  rawInput: Record<string, unknown>,
  errors: Array<FieldValidationError>,
  prefix = '',
) => {
  for (const property of properties) {
    const fieldName = `${prefix}${property.name}`;
    const rawValue = rawInput[property.name];

    if (rawValue === undefined) {
      if (property.defaultValue !== undefined) {
        instance[property.name] = property.defaultValue;
        continue;
      }

      if (instance[property.name] !== undefined) {
        continue;
      }

      if (property.nullable) {
        continue;
      }

      errors.push({ field: fieldName, message: `Missing required field "${fieldName}".` });
      continue;
    }

    if (rawValue === null) {
      if (property.nullable) {
        instance[property.name] = null;
        continue;
      }

      errors.push({ field: fieldName, message: `Field "${fieldName}" cannot be null.` });
      continue;
    }

    const result = coerceValue(fieldName, property.type(), rawValue);

    if (!result.ok) {
      errors.push(...result.errors);
      continue;
    }

    instance[property.name] = result.value;
  }
};

/**
 * Instantiates an Action class and hydrates its `@Property`-decorated flat input fields
 * using each field's explicit type metadata, throwing a `BadRequestError` on invalid input.
 */
export const hydrateAction = <T extends PierkoAction>(ActionClass: T, rawInput: Record<string, unknown> = {}) => {
  const instance = new (ActionClass as unknown as new () => InstanceType<T>)();
  const properties = getActionProperties(ActionClass);
  const errors: Array<FieldValidationError> = [];

  hydrateProperties(instance as Record<string, unknown>, properties, rawInput, errors);

  if (errors.length > 0) {
    throw new BadRequestError(`Validation failed for action "${ActionClass.name}": ${errors[0].message}`, {
      code: 'VALIDATION_ERROR',
      details: errors,
    });
  }

  return instance;
};

export type UnwrapArray<Value> = Value extends ReadonlyArray<infer Element> ? Element : Value;

/**
 * Unwraps a single-element array type reference (`[Model]` -> `Model`), leaving non-array types unchanged.
 */
export const unwrapArrayType = <Value>(value: Value): UnwrapArray<Value> =>
  (Array.isArray(value) ? value[0] : value) as UnwrapArray<Value>;

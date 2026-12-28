/**
 * Walks an object or class constructor's prototype chain up to (excluding)
 * `Function.prototype` and `Object.prototype`, returning entries from most
 * derived to base.
 */
export const getPrototypeChain = (target: object | null): Array<object> =>
  !target || target === Function.prototype || target === Object.prototype
    ? []
    : [target, ...getPrototypeChain(Object.getPrototypeOf(target))];

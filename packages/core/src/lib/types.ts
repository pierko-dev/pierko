export type OperationType = 'mutation' | 'query';

export type PierkoTransport = 'graphql' | 'rest';

export type HttpMethod = 'DELETE' | 'GET' | 'PATCH' | 'POST' | 'PUT' | 'QUERY';

export type AbstractClassType<T = unknown> = abstract new (...args: never) => T;

export type AnyFunction<T = unknown> = (...args: Array<never>) => T;

export type Awaitable<T> = Promise<T> | T;

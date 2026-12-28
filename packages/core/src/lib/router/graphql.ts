import { createGraphQLError, createYoga } from 'graphql-yoga';
import {
  Arg,
  buildSchema,
  Ctx,
  getMetadataStorage,
  InputType,
  Mutation,
  ObjectType,
  Query,
  Resolver as TypeGraphqlResolver,
} from 'type-graphql';

import { hydrateAction } from '../action/index.ts';
import { getProperties, isPierkoEntity } from '../entity/index.ts';
import { HttpError } from '../errors.ts';
import { isPierkoObject } from '../object/index.ts';
import { Node } from '../relay/index.ts';
import type { DiscoveredAction, PierkoResolver } from '../resolver/index.ts';
import { runGuards } from '../traits/guards.ts';
import type { AbstractClassType } from '../types.ts';
import { getPrototypeChain } from '../utils/index.ts';

const visitedObjectTypes = new WeakSet<object>();
const ancestorObjectTypes = new WeakSet<object>();
const visitedInputTypes = new WeakSet<object>();
const ancestorInputTypes = new WeakSet<object>();
let ancestorTypeCounter = 0;

const unwrapType = (typeValue: unknown) => (Array.isArray(typeValue) ? typeValue[0] : typeValue);

const isGraphqlObjectCandidate = (value: unknown): value is AbstractClassType =>
  typeof value === 'function' && (isPierkoEntity(value) || isPierkoObject(value));

const isGraphqlInputCandidate = (value: unknown): value is AbstractClassType =>
  typeof value === 'function' && isPierkoObject(value);

const registerObjectAncestors = (ctor: AbstractClassType) => {
  for (const ancestor of getPrototypeChain(ctor).slice(1)) {
    if (!isGraphqlObjectCandidate(ancestor)) {
      return;
    }

    if (!visitedObjectTypes.has(ancestor) && !ancestorObjectTypes.has(ancestor)) {
      const alreadyRegistered = getMetadataStorage().objectTypes.some((entry) => entry.target === ancestor);

      if (!alreadyRegistered) {
        ancestorObjectTypes.add(ancestor);
        ObjectType(`__PierkoAncestorObject_${++ancestorTypeCounter}_${ancestor.name || 'Base'}`)(ancestor);
      }
    }
  }
};

const registerInputAncestors = (ctor: AbstractClassType) => {
  for (const ancestor of getPrototypeChain(ctor).slice(1)) {
    if (!isGraphqlInputCandidate(ancestor)) {
      return;
    }

    if (!visitedInputTypes.has(ancestor) && !ancestorInputTypes.has(ancestor)) {
      ancestorInputTypes.add(ancestor);
      InputType(`__PierkoAncestorInput_${++ancestorTypeCounter}_${ancestor.name || 'Base'}`)(ancestor);
    }
  }
};

const ensureObjectTypeRegistered = (rawType: unknown) => {
  const candidate = unwrapType(rawType);

  if (typeof candidate !== 'function' || visitedObjectTypes.has(candidate)) {
    return;
  }

  const existing = getMetadataStorage().objectTypes.find((entry) => entry.target === candidate);

  // Non-Pierko @ObjectType classes (e.g. Relay Edge or custom TypeGraphQL types) are already
  // registered, but we still traverse their fields so any nested Pierko entities/objects get registered.
  if (!isGraphqlObjectCandidate(candidate)) {
    if (!existing) {
      return;
    }

    visitedObjectTypes.add(candidate);

    for (const field of getMetadataStorage().fields) {
      if (field.target === candidate) {
        ensureObjectTypeRegistered(field.getType());
      }
    }

    return;
  }

  registerObjectAncestors(candidate);

  if (ancestorObjectTypes.has(candidate)) {
    if (existing) {
      existing.name = candidate.name;

      if (isPierkoEntity(candidate)) {
        existing.interfaceClasses = [...new Set([...(existing.interfaceClasses ?? []), Node])];
      }
    }

    ancestorObjectTypes.delete(candidate);
  } else if (!existing) {
    ObjectType(isPierkoEntity(candidate) ? { implements: Node } : {})(candidate);
  }

  visitedObjectTypes.add(candidate);

  for (const property of getProperties(candidate)) {
    ensureObjectTypeRegistered(property.type());
  }

  for (const field of getMetadataStorage().fields) {
    if (field.target === candidate) {
      ensureObjectTypeRegistered(field.getType());
    }
  }
};

const ensureInputTypeRegistered = (rawType: unknown) => {
  const candidate = unwrapType(rawType);

  if (!isGraphqlInputCandidate(candidate) || visitedInputTypes.has(candidate)) {
    return;
  }

  registerInputAncestors(candidate);

  if (ancestorInputTypes.has(candidate)) {
    const existing = getMetadataStorage().inputTypes.find((entry) => entry.target === candidate);

    if (existing) {
      existing.name = `${candidate.name}Input`;
    }

    ancestorInputTypes.delete(candidate);
  } else {
    InputType(`${candidate.name}Input`)(candidate);
  }

  visitedInputTypes.add(candidate);

  for (const property of getProperties(candidate)) {
    ensureInputTypeRegistered(property.type());
  }
};

export type ResolverActionsGroup = {
  ResolverClass: PierkoResolver;
  actions: ReadonlyArray<DiscoveredAction>;
};

const buildGraphqlResolverClass = ({ ResolverClass, actions }: ResolverActionsGroup) => {
  class DynamicGraphqlResolver {}

  Object.defineProperty(DynamicGraphqlResolver, 'name', {
    value: `${ResolverClass.name}GraphQL`,
  });

  const proto = DynamicGraphqlResolver.prototype as Record<string, unknown>;

  for (const { ActionClass, guards, metadata, name, operation, properties, resolverName } of actions) {
    const fieldName = metadata.schemaName ?? name;
    const isVoidAction = !metadata.returnType;

    if (metadata.returnType) {
      ensureObjectTypeRegistered(metadata.returnType());
    }

    for (const property of properties) {
      ensureInputTypeRegistered(property.type());
    }

    const handler = async (...args: Array<unknown>) => {
      const rawInput = Object.fromEntries(properties.map(({ name }, index) => [name, args[index]]));
      const gqlContext = args[properties.length] as { request?: Request } | undefined;

      try {
        const instance = hydrateAction(ActionClass, rawInput);

        if (guards.length > 0) {
          await runGuards(guards, {
            transport: 'graphql',
            actionName: name,
            resolverName,
            action: instance,
            request: gqlContext?.request,
          });
        }

        const result = await instance.handle();

        return isVoidAction ? true : result;
      } catch (error) {
        if (error instanceof HttpError) {
          throw createGraphQLError(error.message, {
            extensions: {
              code: error.code ?? 'HTTP_ERROR',
              statusCode: error.statusCode,
              ...(error.details !== undefined ? { details: error.details } : {}),
            },
          });
        }

        throw error;
      }
    };

    Object.defineProperty(proto, fieldName, { value: handler, writable: true, enumerable: false, configurable: true });

    const descriptor = Object.getOwnPropertyDescriptor(proto, fieldName);

    if (!descriptor) {
      continue;
    }

    for (const [index, { defaultValue, name, nullable, type }] of properties.entries()) {
      Arg(name, type, { nullable, defaultValue })(proto, fieldName, index);
    }

    Ctx()(proto, fieldName, properties.length);

    const { defaultValue, deprecationReason, description, nullable, returnType } = metadata;
    const gqlOptions = { name: fieldName, nullable, description, deprecationReason, defaultValue };

    const OperationDecorator = operation === 'query' ? Query : Mutation;
    OperationDecorator(returnType ?? (() => Boolean), gqlOptions)(proto, fieldName, descriptor);
  }

  TypeGraphqlResolver()(DynamicGraphqlResolver);

  return DynamicGraphqlResolver;
};

const createFallbackQueryResolver = () => {
  @TypeGraphqlResolver()
  class PierkoFallbackQueryResolver {
    @Query(() => Boolean)
    _pierkoHealth() {
      return true;
    }
  }

  return PierkoFallbackQueryResolver;
};

export type GraphqlHandlerOptions = {
  endpoint: string;
  graphiql?: boolean;
  maskedErrors?: boolean;
};

export const createGraphqlHandler = async (
  groups: ReadonlyArray<ResolverActionsGroup>,
  { endpoint, graphiql, maskedErrors }: GraphqlHandlerOptions,
) => {
  const nonEmptyGroups = groups
    .map(({ actions, ResolverClass }) => ({
      ResolverClass,
      actions: actions.filter(({ transports }) => transports.includes('graphql')),
    }))
    .filter(({ actions }) => actions.length > 0);

  const [firstResolver, ...restResolvers] = nonEmptyGroups.map(buildGraphqlResolverClass);

  if (!firstResolver) {
    return undefined;
  }

  const hasQuery = nonEmptyGroups.some(({ actions }) => actions.some(({ operation }) => operation === 'query'));

  const schema = await buildSchema({
    resolvers: [firstResolver, ...restResolvers, ...(!hasQuery ? [createFallbackQueryResolver()] : [])],
    // Disable TypeGraphQL's default class-validator hook (which dynamically requires `class-validator`);
    // Pierko handles input hydration and validation in hydrateAction().
    validate: false,
  });

  return createYoga({ schema, graphqlEndpoint: endpoint, graphiql, maskedErrors });
};

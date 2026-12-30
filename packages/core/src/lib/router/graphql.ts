import { pascalCase } from 'change-case';
import { createGraphQLError, createYoga } from 'graphql-yoga';
import {
  Arg,
  buildSchema,
  type BuildSchemaOptions,
  type ClassType,
  Ctx,
  Field,
  getMetadataStorage,
  InputType,
  Mutation,
  ObjectType,
  Query,
  Resolver as TypeGraphqlResolver,
} from 'type-graphql';

import { type ConnectionPaginationDirection, hydrateAction } from '../action/index.ts';
import { getConnectionArgFields } from '../action/traits/connection.ts';
import { getProperties, isPierkoEntity, type PropertyMetadata } from '../entity/index.ts';
import { resolveEntityTotalCount } from '../entity/traits/total-count.ts';
import { HttpError } from '../errors.ts';
import { isPierkoInput } from '../input/input.ts';
import { isPierkoObject } from '../object/index.ts';
import { getOrCreateNodeConnection, type PierkoConnectionNode } from '../relay/connection.ts';
import { Node } from '../relay/index.ts';
import type { DiscoveredAction, PierkoResolver } from '../resolver/index.ts';
import { runGuards } from '../traits/guards.ts';
import type { AbstractClassType, OperationType } from '../types.ts';
import { getPrototypeChain, unwrapArrayType } from '../utils/index.ts';

export type PierkoGraphQlArgsStyle = 'flat' | 'input';

export type PierkoGraphQlInputStyle =
  | 'mutations'
  | 'input'
  | 'flat'
  | {
      query?: PierkoGraphQlArgsStyle;
      mutation?: PierkoGraphQlArgsStyle;
    };

const visitedObjectTypes = new WeakSet<object>();
const ancestorObjectTypes = new WeakSet<object>();
const visitedInputTypes = new WeakSet<object>();
const ancestorInputTypes = new WeakSet<object>();
const connectionArgsInputCache = new Map<string, new () => Record<string, unknown>>();
let ancestorTypeCounter = 0;

const isGraphqlObjectCandidate = (value: unknown): value is AbstractClassType =>
  typeof value === 'function' && (isPierkoEntity(value) || isPierkoObject(value));

const isGraphqlInputCandidate = (value: unknown): value is AbstractClassType =>
  typeof value === 'function' && (isPierkoInput(value) || isPierkoObject(value));

// PierkoInput subclasses keep their verbatim name (e.g. DistrictsFilter), while PierkoObject
// subclasses used as inputs get an "Input" suffix to avoid colliding with their ObjectType.
const resolveInputTypeName = (candidate: AbstractClassType) =>
  isPierkoInput(candidate) ? candidate.name : `${candidate.name.replace(/Input$/, '')}Input`;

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
  const candidate = unwrapArrayType(rawType);

  if (typeof candidate !== 'function' || visitedObjectTypes.has(candidate)) {
    return;
  }

  const existing = getMetadataStorage().objectTypes.find((entry) => entry.target === candidate);

  // Non-Pierko @ObjectType classes (e.g. Relay Connection/Edge or custom TypeGraphQL types) are already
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
  const candidate = unwrapArrayType(rawType);

  if (!isGraphqlInputCandidate(candidate) || visitedInputTypes.has(candidate)) {
    return;
  }

  registerInputAncestors(candidate);

  const inputTypeName = resolveInputTypeName(candidate);

  if (ancestorInputTypes.has(candidate)) {
    const existing = getMetadataStorage().inputTypes.find((entry) => entry.target === candidate);

    if (existing) {
      existing.name = inputTypeName;
    }

    ancestorInputTypes.delete(candidate);
  } else {
    InputType(inputTypeName)(candidate);
  }

  visitedInputTypes.add(candidate);

  for (const property of getProperties(candidate)) {
    ensureInputTypeRegistered(property.type());
  }
};

const createDynamicInputClass = (typeName: string, properties: ReadonlyArray<PropertyMetadata>) => {
  class DynamicActionInput {}

  Object.defineProperty(DynamicActionInput, 'name', { value: typeName });

  for (const { name, options, type, ...fieldOptions } of properties) {
    Field(type, { ...fieldOptions, ...options.field })(DynamicActionInput.prototype, name);
  }

  InputType(typeName)(DynamicActionInput);

  return DynamicActionInput as new () => Record<string, unknown>;
};

const CONNECTION_INPUT_TYPE_NAMES: Readonly<Record<ConnectionPaginationDirection, string>> = {
  forward: 'ForwardConnectionArgsInput',
  backward: 'BackwardConnectionArgsInput',
  both: 'ConnectionArgsInput',
};

const getOrCreateConnectionArgsInputClass = (typeName: string, direction: ConnectionPaginationDirection) => {
  const cacheKey = `${typeName}:${direction}`;
  const cached = connectionArgsInputCache.get(cacheKey);

  if (cached) {
    return cached;
  }

  const InputClass = createDynamicInputClass(typeName, getConnectionArgFields(direction));

  connectionArgsInputCache.set(cacheKey, InputClass);

  return InputClass;
};

const resolveOperationInputStyle = (
  inputStyle: PierkoGraphQlInputStyle,
  operation: OperationType,
): PierkoGraphQlArgsStyle => {
  if (inputStyle === 'mutations') {
    return operation === 'mutation' ? 'input' : 'flat';
  }

  if (inputStyle === 'input' || inputStyle === 'flat') {
    return inputStyle;
  }

  return operation === 'mutation' ? (inputStyle.mutation ?? 'input') : (inputStyle.query ?? 'flat');
};

type GraphqlArgSlot =
  | { kind: 'field'; property: PropertyMetadata }
  | { kind: 'group'; argName: string; inputClass: new () => Record<string, unknown>; nullable: boolean };

const buildArgSlots = (
  { metadata, operation, properties, restBindings }: DiscoveredAction,
  fieldName: string,
  inputStyle: PierkoGraphQlInputStyle,
  liftPathArgs: boolean,
): ReadonlyArray<GraphqlArgSlot> => {
  const slots: Array<GraphqlArgSlot> = [];

  // 1. Handle Relay connection pagination args configured via WithConnection(...).
  const paginationConfig =
    metadata.connection?.pagination && typeof metadata.connection.pagination === 'object'
      ? {
          direction: metadata.connection.pagination.direction ?? ('both' as const),
          input: metadata.connection.pagination.input ?? false,
        }
      : undefined;

  const paginationFieldNames = new Set(
    paginationConfig ? getConnectionArgFields(paginationConfig.direction).map(({ name }) => name) : [],
  );

  const paginationProps = properties.filter(({ name }) => paginationFieldNames.has(name));
  const nonPaginationProps = properties.filter(({ name }) => !paginationFieldNames.has(name));

  if (paginationConfig && paginationProps.length > 0) {
    if (!paginationConfig.input) {
      for (const property of paginationProps) {
        slots.push({ kind: 'field', property });
      }
    } else {
      const argName =
        typeof paginationConfig.input === 'object' && paginationConfig.input.argName
          ? paginationConfig.input.argName
          : 'pagination';
      const typeName =
        typeof paginationConfig.input === 'object' && paginationConfig.input.typeName
          ? paginationConfig.input.typeName
          : CONNECTION_INPUT_TYPE_NAMES[paginationConfig.direction];
      const inputClass = getOrCreateConnectionArgsInputClass(typeName, paginationConfig.direction);

      slots.push({ kind: 'group', argName, inputClass, nullable: true });
    }
  }

  // 2. Determine whether non-pagination properties should be wrapped in a generated GraphQL InputType.
  const explicitInputConfig = metadata.graphqlInput;
  const shouldWrap =
    explicitInputConfig === false
      ? false
      : explicitInputConfig !== undefined
        ? true
        : resolveOperationInputStyle(inputStyle, operation) === 'input';

  if (!shouldWrap) {
    for (const property of nonPaginationProps) {
      slots.push({ kind: 'field', property });
    }

    return slots;
  }

  // 3. Separate any lifted fields (e.g. path params or explicit `separate`) from wrapped input fields.
  const separateOption = explicitInputConfig ? explicitInputConfig.separate : undefined;
  const pathBoundFields = new Set(restBindings.filter(({ source }) => source === 'pathParam').map(({ field }) => field));
  const separateFields =
    separateOption === 'pathParams'
      ? pathBoundFields
      : Array.isArray(separateOption)
        ? new Set(separateOption)
        : liftPathArgs
          ? pathBoundFields
          : new Set<string>();

  const separateProps = nonPaginationProps.filter(({ name }) => separateFields.has(name));
  const wrappedProps = nonPaginationProps.filter(({ name }) => !separateFields.has(name));

  // ID-only rule: when using implicit global wrapping (no explicit WithGraphQLInput trait),
  // keep single `id`-only actions flat (e.g. `deleteUser(id: ID!): Boolean!`).
  const isImplicitIdOnly =
    explicitInputConfig === undefined &&
    separateProps.length === 0 &&
    slots.length === 0 &&
    wrappedProps.length === 1 &&
    wrappedProps[0].name === 'id';

  if (isImplicitIdOnly) {
    slots.push({ kind: 'field', property: wrappedProps[0] });

    return slots;
  }

  for (const property of separateProps) {
    slots.push({ kind: 'field', property });
  }

  if (wrappedProps.length > 0) {
    const inputTypeName = (explicitInputConfig && explicitInputConfig.name) || `${pascalCase(fieldName)}Input`;
    const argName = (explicitInputConfig && explicitInputConfig.argName) || 'input';
    const allWrappedOptional = wrappedProps.every((prop) => prop.nullable || prop.defaultValue !== undefined);
    const nullable =
      explicitInputConfig && explicitInputConfig.nullable !== undefined
        ? explicitInputConfig.nullable
        : operation === 'mutation'
          ? false
          : allWrappedOptional;

    const inputClass = createDynamicInputClass(inputTypeName, wrappedProps);
    slots.push({ kind: 'group', argName, inputClass, nullable });
  }

  return slots;
};

export type ResolverActionsGroup = {
  ResolverClass: PierkoResolver;
  actions: ReadonlyArray<DiscoveredAction>;
};

const resolveGraphqlReturnType = (metadata: DiscoveredAction['metadata']) => {
  if (!metadata.returnType) {
    return undefined;
  }

  if (metadata.connection) {
    const NodeClass = metadata.returnType() as ClassType<PierkoConnectionNode>;
    const totalCount = metadata.connection.totalCount ?? resolveEntityTotalCount(NodeClass) ?? true;
    const ConnectionClass = getOrCreateNodeConnection(NodeClass, { name: metadata.connection.name, totalCount });

    return () => ConnectionClass;
  }

  return metadata.returnType;
};

const buildGraphqlResolverClass = (
  { ResolverClass, actions }: ResolverActionsGroup,
  inputStyle: PierkoGraphQlInputStyle,
  liftPathArgs: boolean,
) => {
  class DynamicGraphqlResolver {}

  Object.defineProperty(DynamicGraphqlResolver, 'name', {
    value: `${ResolverClass.name}GraphQL`,
  });

  const proto = DynamicGraphqlResolver.prototype as Record<string, unknown>;

  for (const action of actions) {
    const { ActionClass, guards, metadata, name, operation, properties, resolverName } = action;
    const fieldName = metadata.schemaName ?? name;
    const isVoidAction = !metadata.returnType;
    const resolvedReturnType = resolveGraphqlReturnType(metadata);

    if (resolvedReturnType) {
      ensureObjectTypeRegistered(resolvedReturnType());
    }

    for (const property of properties) {
      ensureInputTypeRegistered(property.type());
    }

    const argSlots = buildArgSlots(action, fieldName, inputStyle, liftPathArgs);

    const handler = async (...args: Array<unknown>) => {
      const rawInput = argSlots.reduce<Record<string, unknown>>((acc, slot, index) => {
        const value = args[index];

        if (slot.kind === 'field') {
          return { ...acc, [slot.property.name]: value };
        }

        if (value && typeof value === 'object') {
          return { ...acc, ...value };
        }

        return acc;
      }, {});

      const gqlContext = args[argSlots.length] as { request?: Request } | undefined;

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
          const { code, details, message, statusCode } = error;

          throw createGraphQLError(message, { extensions: { code: code ?? 'HTTP_ERROR', statusCode, details } });
        }

        throw error;
      }
    };

    Object.defineProperty(proto, fieldName, { value: handler, writable: true, enumerable: false, configurable: true });

    const descriptor = Object.getOwnPropertyDescriptor(proto, fieldName);

    if (!descriptor) {
      continue;
    }

    for (const [index, slot] of argSlots.entries()) {
      if (slot.kind === 'field') {
        const { defaultValue, name: propName, nullable, options, type } = slot.property;

        Arg(propName, type, {
          nullable,
          defaultValue,
          description: options.field?.description,
          deprecationReason: options.field?.deprecationReason,
        })(proto, fieldName, index);
      } else {
        Arg(slot.argName, () => slot.inputClass, { nullable: slot.nullable })(proto, fieldName, index);
      }
    }

    Ctx()(proto, fieldName, argSlots.length);

    const { defaultValue, deprecationReason, description, nullable = false } = metadata;
    const gqlOptions = { name: fieldName, nullable, description, deprecationReason, defaultValue };

    const OperationDecorator = operation === 'query' ? Query : Mutation;
    OperationDecorator(resolvedReturnType ?? (() => Boolean), gqlOptions)(proto, fieldName, descriptor);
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
  emitSchemaFile?: BuildSchemaOptions['emitSchemaFile'];
  inputStyle?: PierkoGraphQlInputStyle;
  liftPathArgs?: boolean;
};

export const createGraphqlHandler = async (
  groups: ReadonlyArray<ResolverActionsGroup>,
  {
    emitSchemaFile,
    endpoint,
    graphiql,
    inputStyle = 'mutations',
    liftPathArgs = false,
    maskedErrors,
  }: GraphqlHandlerOptions,
) => {
  const nonEmptyGroups = groups
    .map(({ actions, ResolverClass }) => ({
      ResolverClass,
      actions: actions.filter(({ transports }) => transports.includes('graphql')),
    }))
    .filter(({ actions }) => actions.length > 0);

  const [firstResolver, ...restResolvers] = nonEmptyGroups.map((group) =>
    buildGraphqlResolverClass(group, inputStyle, liftPathArgs),
  );

  if (!firstResolver) {
    return undefined;
  }

  const hasQuery = nonEmptyGroups.some(({ actions }) => actions.some(({ operation }) => operation === 'query'));

  const schema = await buildSchema({
    resolvers: [firstResolver, ...restResolvers, ...(!hasQuery ? [createFallbackQueryResolver()] : [])],
    // Disable TypeGraphQL's default class-validator hook (which dynamically requires `class-validator`);
    // Pierko handles input hydration and validation in hydrateAction().
    validate: false,
    emitSchemaFile,
  });

  return createYoga({ schema, graphqlEndpoint: endpoint, graphiql, maskedErrors });
};

import type { GraphQLScalarType } from 'graphql';
import { type ClassType, Field, type FieldOptions, Float, ID, Int } from 'type-graphql';
import {
  Column,
  type ColumnOptions,
  JoinColumn,
  JoinTable,
  ManyToMany,
  ManyToOne,
  OneToMany,
  OneToOne,
  type RelationOptions,
} from 'typeorm';

import { isPierkoObject, type PierkoObject } from '../object/object.ts';
import type { AbstractClassType } from '../types.ts';
import { getPrototypeChain } from '../utils/index.ts';

import { type InferredColumnKind, recordInferredColumn } from './column-types.ts';
import { type BaseEntity, isPierkoEntity } from './entity.ts';

export type PropertyScalarType = typeof String | typeof Number | typeof Boolean | typeof Date | GraphQLScalarType;
export type PropertyEnumType = Record<string, string | number>;
export type PropertySingleType =
  | PropertyScalarType
  | PropertyEnumType
  | AbstractClassType<PierkoObject>
  | AbstractClassType<BaseEntity>
  | ClassType;
export type PropertyType = PropertySingleType | [PropertySingleType];
export type PropertyTypeFactory = () => PropertyType;

export type PropertyOptions = {
  nullable?: boolean;
  defaultValue?: unknown;
  field?: Omit<FieldOptions, 'nullable'>;
} & (
  | { column?: Omit<ColumnOptions, 'nullable'>; relation?: never }
  | {
      column?: never;
      relation: {
        type?: 'many-to-one' | 'one-to-many' | 'many-to-many' | 'one-to-one';
        options?: RelationOptions;
      } & (
        | {
            // oxlint-disable-next-line typescript/no-explicit-any
            inverseSide: string | ((object: any) => any);
            main?: never;
          }
        | { inverseSide?: never; main: true }
      );
    }
);

export type PropertyMetadata = {
  name: string;
  type: PropertyTypeFactory;
  nullable: boolean;
  defaultValue?: unknown;
  options: PropertyOptions;
};

const propertyRegistry = new WeakMap<object, Map<string, PropertyMetadata>>();

const recordPropertyMetadata = (targetConstructor: object, metadata: PropertyMetadata) => {
  const existing = propertyRegistry.get(targetConstructor);

  if (existing) {
    existing.set(metadata.name, metadata);
  } else {
    propertyRegistry.set(targetConstructor, new Map([[metadata.name, metadata]]));
  }
};

/**
 * Returns all `@Property`-decorated fields declared on `Class` and its ancestors,
 * with derived declarations overriding ancestor declarations of the same name.
 */
export const getProperties = (Class: AbstractClassType) => [
  ...new Map(
    getPrototypeChain(Class)
      .reverse()
      .flatMap((current) => [...(propertyRegistry.get(current) ?? [])]),
  ).values(),
];

export const getPropertyNames = (Class: AbstractClassType) => getProperties(Class).map(({ name }) => name);

const getRelationType = (isArray: boolean, main: boolean) => {
  if (isArray) {
    if (main) {
      return 'many-to-many';
    }

    return 'one-to-many';
  }

  if (main) {
    return 'one-to-one';
  }

  return 'many-to-one';
};

const SCALAR_COLUMN_TYPES = new Map<unknown, ColumnOptions['type']>([
  [String, String],
  [Number, Number],
  [Boolean, Boolean],
  [Date, Date],
  [Int, 'int'],
  [Float, 'float'],
  [ID, 'varchar'],
]);

const inferColumnOptions = (type: PropertyTypeFactory): { options: Partial<ColumnOptions>; kind?: InferredColumnKind } => {
  const resolved = type();
  const resolvedType = SCALAR_COLUMN_TYPES.get(Array.isArray(resolved) ? resolved[0] : resolved);

  if (resolvedType === undefined) {
    return {
      options: { type: 'simple-json' },
      kind: { kind: 'json' },
    };
  }

  if (Array.isArray(resolved)) {
    return {
      options: { type: resolvedType, array: true },
      kind: { kind: 'primitive-array', elementType: resolvedType },
    };
  }

  return {
    options: { type: resolvedType },
    ...(resolvedType === Date ? { kind: { kind: 'date' } } : {}),
  };
};

export function Property(type: PropertyTypeFactory, options: PropertyOptions = { nullable: false }) {
  return (target: object, name: string | symbol) => {
    if (typeof name !== 'string') {
      throw new Error(`@Property only supports string property keys, got ${String(name)}.`);
    }

    const { column, defaultValue, field, nullable = false, relation } = options;

    recordPropertyMetadata(target.constructor, { name, type, nullable, defaultValue, options });

    const isEntity = isPierkoEntity(target.constructor);
    const isObject = isPierkoObject(target.constructor);

    // Actions bind flat fields dynamically per transport (REST binding / GraphQL @Arg),
    // whereas Entities and PierkoObjects expose fields directly as GraphQL ObjectType fields.
    if (isEntity || isObject) {
      Field(type, { nullable, ...(defaultValue !== undefined ? { defaultValue } : {}), ...field })(target, name);
    }

    // Only Entities map properties to TypeORM database columns and relations.
    if (!isEntity) {
      return;
    }

    if ('relation' in options && relation) {
      const { type: explicitType, inverseSide, main = false, options: relationOptions = {} } = relation;

      const resolveTarget = () => {
        const resolved = type();
        const resolvedTarget = Array.isArray(resolved) ? resolved[0] : resolved;

        if (typeof resolvedTarget !== 'function') {
          throw new Error(`@Property relation "${name}" must target an Entity class.`);
        }

        return resolvedTarget;
      };

      const relationType =
        explicitType ??
        (() => {
          const resolved = type();
          const isArray = Array.isArray(resolved);
          const resolvedTarget = isArray ? resolved[0] : resolved;

          if (typeof resolvedTarget !== 'function') {
            throw new Error(`@Property relation "${name}" must target an Entity class.`);
          }

          return getRelationType(isArray, main);
        })();

      const targetEntity = resolveTarget;
      const mergedOptions = { nullable, ...relationOptions };

      switch (relationType) {
        case 'many-to-one':
          ManyToOne(targetEntity, inverseSide, mergedOptions)(target, name);

          JoinColumn()(target, name);

          break;
        case 'one-to-many':
          if (!inverseSide) {
            throw new Error(`@Property one-to-many relation "${name}" requires an inverseSide.`);
          }

          OneToMany(targetEntity, inverseSide, mergedOptions)(target, name);

          break;
        case 'many-to-many':
          ManyToMany(targetEntity, inverseSide, mergedOptions)(target, name);

          if (main) {
            JoinTable()(target, name);
          }

          break;
        case 'one-to-one':
          OneToOne(targetEntity, inverseSide, mergedOptions)(target, name);

          if (main) {
            JoinColumn()(target, name);
          }

          break;
      }

      return;
    }

    const hasExplicitColumnType = column?.type !== undefined || column?.array !== undefined;
    const { options: inferredOptions, kind } = hasExplicitColumnType
      ? { options: {}, kind: undefined }
      : inferColumnOptions(type);

    if (kind) {
      recordInferredColumn(target.constructor, name, kind);
    }

    Column({ ...inferredOptions, nullable, ...column })(target, name);
  };
}

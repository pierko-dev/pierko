import { Field, ID } from 'type-graphql';

import type { PierkoInput } from '../input/input.ts';
import type { PierkoObject } from '../object/object.ts';
import type { AbstractClassType, AnyFunction } from '../types.ts';
import { unwrapArrayType } from '../utils/index.ts';

import { type BaseEntity, type EntityTraitSystemKeys, isPierkoEntity, isSystemEntityTraitClass } from './entity.ts';
import { getProperties, type PropertyMetadata, recordPropertyMetadata } from './property.ts';

export type FieldSource = AbstractClassType<BaseEntity> | AbstractClassType<PierkoObject> | AbstractClassType<PierkoInput>;

type IsEntityRelation<FieldValue> =
  NonNullable<FieldValue> extends BaseEntity
    ? true
    : NonNullable<FieldValue> extends ReadonlyArray<infer Element>
      ? NonNullable<Element> extends BaseEntity
        ? true
        : false
      : false;

type ExcludedSourceKeys<Target> = Target extends BaseEntity
  ? keyof BaseEntity | EntityTraitSystemKeys<Target> | symbol
  : Target extends PierkoObject
    ? keyof PierkoObject | symbol
    : Target extends PierkoInput
      ? keyof PierkoInput | symbol
      : symbol;

export type WritableFields<Target> = {
  [Key in Exclude<keyof Target, ExcludedSourceKeys<Target>> as Target[Key] extends AnyFunction
    ? never
    : IsEntityRelation<Target[Key]> extends true
      ? never
      : Key]: Target[Key];
};

export type FieldSourceKey<Source extends FieldSource> = keyof WritableFields<InstanceType<Source>> & string;

type PartialNullable<Fields> = {
  [Key in keyof Fields]?: Fields[Key] | null;
};

type PickOrOmit<Fields extends object, PickedKey extends keyof Fields, OmittedKey extends keyof Fields> = [
  PickedKey,
] extends [never]
  ? Omit<Fields, OmittedKey>
  : Pick<Fields, PickedKey>;

export type DefaultIncludeId<Source extends FieldSource, IsPartial extends boolean> =
  InstanceType<Source> extends BaseEntity ? IsPartial : false;

type Flatten<Fields> = { [Key in keyof Fields]: Fields[Key] };

export type SelectedFields<
  Source extends FieldSource,
  PickedKey extends FieldSourceKey<Source>,
  OmittedKey extends FieldSourceKey<Source>,
  IsPartial extends boolean,
  IncludeId extends boolean,
> = Flatten<
  (IncludeId extends true ? { id: string } : unknown) &
    (IsPartial extends true
      ? PartialNullable<PickOrOmit<WritableFields<InstanceType<Source>>, PickedKey, OmittedKey>>
      : PickOrOmit<WritableFields<InstanceType<Source>>, PickedKey, OmittedKey>)
>;

export type FieldSelectionOptions<
  Source extends FieldSource,
  PickedKey extends FieldSourceKey<Source> = never,
  OmittedKey extends FieldSourceKey<Source> = never,
  IsPartial extends boolean = false,
  IncludeId extends boolean = DefaultIncludeId<Source, IsPartial>,
> = {
  /** Make all derived fields optional/nullable and strip default values (ideal for update actions). */
  partial?: IsPartial;
  /**
   * Whether to include a required `id: string` (`ID!`) field from the Entity.
   * Defaults to `true` when `Source` is an `Entity` and `partial: true`, and `false` otherwise.
   */
  id?: IncludeId;
} & (
  | { pick: ReadonlyArray<PickedKey>; omit?: never }
  | { omit: ReadonlyArray<OmittedKey>; pick?: never }
  | { pick?: never; omit?: never }
);

const isRelationProperty = (property: PropertyMetadata) =>
  'relation' in property.options && Boolean(property.options.relation);

const toDerivedProperty = (
  { defaultValue, name, nullable, options, type }: PropertyMetadata,
  partial: boolean,
): PropertyMetadata => {
  if (partial) {
    const field =
      options.field && 'defaultValue' in options.field
        ? Object.fromEntries(Object.entries(options.field).filter(([key]) => key !== 'defaultValue'))
        : options.field;

    return { name, type, nullable: true, options: { nullable: true, field } };
  }

  return { name, type, nullable, defaultValue, options: { nullable, defaultValue, field: options.field } };
};

export const copySelectedProperties = <
  Source extends FieldSource,
  const PickedKey extends FieldSourceKey<Source> = never,
  const OmittedKey extends FieldSourceKey<Source> = never,
  const IsPartial extends boolean = false,
  const IncludeId extends boolean = DefaultIncludeId<Source, IsPartial>,
>(
  SourceClass: Source,
  TargetClass: AbstractClassType,
  options?: FieldSelectionOptions<Source, PickedKey, OmittedKey, IsPartial, IncludeId>,
  { registerGraphqlFields = false }: { registerGraphqlFields?: boolean } = {},
) => {
  const sourceName = SourceClass.name || '<anonymous>';
  const partial = options?.partial ?? false;
  const includeId = options?.id ?? (isPierkoEntity(SourceClass) && partial);

  if (options?.pick && options?.omit) {
    throw new Error(`Cannot specify both "pick" and "omit" when deriving fields from "${sourceName}".`);
  }

  const writableProps = getProperties(SourceClass, { exclude: isSystemEntityTraitClass }).filter(
    (property) => !isRelationProperty(property) && !isPierkoEntity(unwrapArrayType(property.type())),
  );
  const availableNames = new Set(writableProps.map(({ name }) => name));

  const selectedProps = (() => {
    if (options?.pick) {
      const missing = options.pick.filter((key) => !availableNames.has(key));

      if (missing.length > 0) {
        throw new Error(`Cannot pick unknown or non-writable field(s) (${missing.join(', ')}) from "${sourceName}".`);
      }

      const byName = new Map(writableProps.map((prop) => [prop.name, prop]));
      return options.pick.map((key) => byName.get(key)).filter((prop): prop is PropertyMetadata => prop !== undefined);
    }

    if (options?.omit) {
      const missing = options.omit.filter((key) => !availableNames.has(key));

      if (missing.length > 0) {
        throw new Error(`Cannot omit unknown or non-writable field(s) (${missing.join(', ')}) from "${sourceName}".`);
      }

      const omitted = new Set<string>(options.omit);
      return writableProps.filter(({ name }) => !omitted.has(name));
    }

    return writableProps;
  })();

  const idProperty: ReadonlyArray<PropertyMetadata> =
    includeId && !selectedProps.some(({ name }) => name === 'id')
      ? [{ name: 'id', type: () => ID, nullable: false, options: { nullable: false } }]
      : [];

  const finalProps = [...idProperty, ...selectedProps.map((property) => toDerivedProperty(property, partial))];

  for (const property of finalProps) {
    recordPropertyMetadata(TargetClass, property);

    if (registerGraphqlFields) {
      const { name, options, type, ...fieldOptions } = property;

      Field(type, { ...fieldOptions, ...options.field })(TargetClass.prototype, name);
    }
  }
};

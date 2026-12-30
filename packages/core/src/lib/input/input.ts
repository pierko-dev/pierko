import type { ClassType } from 'type-graphql';

import {
  copySelectedProperties,
  type DefaultIncludeId,
  type FieldSelectionOptions,
  type FieldSource,
  type FieldSourceKey,
  type SelectedFields,
} from '../entity/fields.ts';

const PIERKO_INPUT = Symbol('pierko:input');

export class PierkoInput {
  static readonly [PIERKO_INPUT] = true;

  declare readonly [PIERKO_INPUT]: true;

  static create<Instance extends PierkoInput>(this: new () => Instance, data?: Partial<Instance>): Instance {
    return Object.assign(new this(), data);
  }

  /**
   * Derives a reusable `PierkoInput` base class copying selected `@Property` fields
   * from an `Entity`, `PierkoObject`, or another `PierkoInput`.
   */
  static from<
    Source extends FieldSource,
    const PickedKey extends FieldSourceKey<Source> = never,
    const OmittedKey extends FieldSourceKey<Source> = never,
    const IsPartial extends boolean = false,
    const IncludeId extends boolean = DefaultIncludeId<Source, IsPartial>,
  >(
    SourceClass: Source,
    options?: FieldSelectionOptions<Source, PickedKey, OmittedKey, IsPartial, IncludeId>,
  ): ClassType<PierkoInput & SelectedFields<Source, PickedKey, OmittedKey, IsPartial, IncludeId>> & typeof PierkoInput {
    class DerivedInput extends PierkoInput {}

    copySelectedProperties(SourceClass, DerivedInput, options, { registerGraphqlFields: true });

    return DerivedInput as unknown as ClassType<
      PierkoInput & SelectedFields<Source, PickedKey, OmittedKey, IsPartial, IncludeId>
    > &
      typeof PierkoInput;
  }
}

export type PierkoInputClass<Fields extends object = object> = (new () => PierkoInput & Fields) & {
  create(data?: Partial<PierkoInput & Fields>): PierkoInput & Fields;
} & typeof PierkoInput;

export const isPierkoInput = (Class: unknown): Class is typeof PierkoInput =>
  typeof Class === 'function' && PIERKO_INPUT in Class && Class[PIERKO_INPUT] === true;

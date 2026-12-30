import {
  copySelectedProperties,
  type DefaultIncludeId,
  type FieldSelectionOptions,
  type FieldSource,
  type FieldSourceKey,
  type SelectedFields,
} from '../../entity/fields.ts';
import { createActionMixin, type PierkoActionTrait } from '../action.ts';

/**
 * Derives typed `@Property` input fields onto an Action from an `Entity`, `PierkoObject`, or `PierkoInput`,
 * automatically stripping Entity system-managed fields (`id` and any `createSystemEntityTrait` fields such as
 * `WithTimestamps`, `WithSoftDelete`, `WithVersion`) and relations.
 *
 * When `partial: true` is set, every derived field becomes optional/nullable with default values stripped,
 * and for `Entity` sources a required `id: string` (`ID!`) field is included automatically (pass `id: false` to omit).
 */
export const WithFields = <
  Source extends FieldSource,
  const PickedKey extends FieldSourceKey<Source> = never,
  const OmittedKey extends FieldSourceKey<Source> = never,
  const IsPartial extends boolean = false,
  const IncludeId extends boolean = DefaultIncludeId<Source, IsPartial>,
>(
  SourceClass: Source,
  options?: FieldSelectionOptions<Source, PickedKey, OmittedKey, IsPartial, IncludeId>,
): PierkoActionTrait<Record<never, never>, SelectedFields<Source, PickedKey, OmittedKey, IsPartial, IncludeId>> =>
  createActionMixin((BaseClass) => {
    abstract class DerivedFieldsAction extends BaseClass {}

    copySelectedProperties(SourceClass, DerivedFieldsAction, options);

    return DerivedFieldsAction;
  });

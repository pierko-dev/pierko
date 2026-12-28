import { createActionTrait, isPierkoAction, type PierkoActionTrait } from '../action/action.ts';
import type { ActionMetadataConfig } from '../action/metadata.ts';
import type { BaseResolver, PierkoResolverTrait } from '../resolver/resolver.ts';

export type PierkoSharedTrait = PierkoActionTrait & PierkoResolverTrait<Record<never, never>>;

export const createActionResolverTrait = (
  actionPatch: Partial<ActionMetadataConfig>,
  onResolver: (ResolverSubclass: typeof BaseResolver) => void,
) => {
  const actionTrait = createActionTrait(actionPatch);

  return ((BaseClass: unknown) => {
    if (isPierkoAction(BaseClass)) {
      return actionTrait(BaseClass);
    }

    class ConfiguredResolver extends (BaseClass as typeof BaseResolver) {}

    onResolver(ConfiguredResolver);

    return ConfiguredResolver;
  }) as PierkoSharedTrait;
};

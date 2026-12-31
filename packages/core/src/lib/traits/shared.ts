import { createActionTrait, isPierkoAction, markActionTrait, type PierkoActionTrait } from '../action/action.ts';
import type { ActionMetadataPatch } from '../action/metadata.ts';
import { type BaseResolver, markResolverTrait, type PierkoResolverTrait } from '../resolver/resolver.ts';

export type PierkoSharedTrait = PierkoActionTrait & PierkoResolverTrait<Record<never, never>>;

export const createActionResolverTrait = (
  actionPatch: ActionMetadataPatch,
  onResolver: (ResolverSubclass: typeof BaseResolver) => void,
) => {
  const actionTrait = createActionTrait(actionPatch);

  return markResolverTrait(
    markActionTrait((BaseClass: unknown) => {
      if (isPierkoAction(BaseClass)) {
        return actionTrait(BaseClass);
      }

      class ConfiguredResolver extends (BaseClass as typeof BaseResolver) {}

      onResolver(ConfiguredResolver);

      return ConfiguredResolver;
    }),
  ) as unknown as PierkoSharedTrait;
};

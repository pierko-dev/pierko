import { createActionTrait } from '../action.ts';

declare module '../metadata.ts' {
  interface ActionMetadataConfig {
    disabled?: boolean;
  }
}

/**
 * Debug/development-only trait marking an Action as temporarily disabled across all transports
 * (neither REST nor GraphQL). Emits a console warning during resolver discovery so disabled
 * actions aren't silently forgotten before release.
 */
export const DisabledAction = createActionTrait({ disabled: true });

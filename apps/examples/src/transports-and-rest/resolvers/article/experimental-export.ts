import { Action, DisabledAction } from 'pierko';

/**
 * Temporarily disabled across all transports. Pierko logs a console warning on startup
 * so disabled actions are never silently forgotten.
 */
export class ExperimentalExportAction extends Action(DisabledAction) {
  handle() {
    // Work in progress
  }
}

import type { ContentlessStatusCode, StatusCode } from 'hono/utils/http-status';

import {
  type ActionTraitMode,
  type BaseAction,
  createActionMixin,
  type PierkoAction,
  registerActionCreationValidator,
} from '../action.ts';
import {
  ACTION_METADATA,
  appendActionTransport,
  getActionMetadata,
  mergeActionMetadata,
  registerActionValidator,
} from '../metadata.ts';

const ACTION_RUNTIME_STATUS_CODE = Symbol('pierko:action:runtime-status-code');

export const DEFAULT_VOID_STATUS_CODE = 204 satisfies StatusCode;
export const DEFAULT_RETURNING_STATUS_CODE = 200 satisfies StatusCode;

const CONTENTLESS_STATUS_CODES = new Set<StatusCode>([101, 204, 205, 304] satisfies ReadonlyArray<ContentlessStatusCode>);

export const isContentlessStatusCode = (code: StatusCode): code is ContentlessStatusCode =>
  CONTENTLESS_STATUS_CODES.has(code);

declare module '../metadata.ts' {
  interface ActionMetadataConfig {
    statusCode?: StatusCode;
  }
}

registerActionCreationValidator((ActionClass) => {
  const { returnType, statusCode } = ActionClass[ACTION_METADATA];

  if (returnType && statusCode !== undefined && isContentlessStatusCode(statusCode)) {
    throw new Error(`Returning Action cannot be combined with contentless status code ${statusCode}.`);
  }
});

registerActionValidator(({ actionName, metadata }) => {
  if (metadata.returnType && metadata.statusCode !== undefined && isContentlessStatusCode(metadata.statusCode)) {
    throw new Error(
      `Action "${actionName}" declares a return type and cannot use contentless status code ${metadata.statusCode}.`,
    );
  }
});

const hasRuntimeStatusCode = (
  action: BaseAction<unknown>,
): action is BaseAction<unknown> & { [ACTION_RUNTIME_STATUS_CODE]: StatusCode } =>
  ACTION_RUNTIME_STATUS_CODE in action && action[ACTION_RUNTIME_STATUS_CODE] !== undefined;

export const getActionStatusCode = (action: BaseAction<unknown>, defaultStatusCode?: StatusCode): StatusCode => {
  if (hasRuntimeStatusCode(action)) {
    return action[ACTION_RUNTIME_STATUS_CODE];
  }

  const metadata = getActionMetadata(action.constructor as PierkoAction);

  if (metadata.statusCode !== undefined) {
    return metadata.statusCode;
  }

  return defaultStatusCode ?? (metadata.returnType ? DEFAULT_RETURNING_STATUS_CODE : DEFAULT_VOID_STATUS_CODE);
};

class StatusCodeHelpers {
  declare [ACTION_RUNTIME_STATUS_CODE]?: StatusCode;

  /**
   * Overrides the HTTP success status code for this request at runtime.
   */
  setStatusCode(code: StatusCode) {
    const metadata = getActionMetadata(this.constructor as PierkoAction);

    if (metadata.returnType && isContentlessStatusCode(code)) {
      throw new Error(
        `Action "${this.constructor.name}" declares a return type and cannot use contentless status code ${code}.`,
      );
    }

    this[ACTION_RUNTIME_STATUS_CODE] = code;

    return this;
  }
}

export const statusCodeHelperDescriptors = Object.fromEntries(
  Object.entries(Object.getOwnPropertyDescriptors(StatusCodeHelpers.prototype)).filter(
    ([key]) => key !== 'constructor',
  ),
);

export type StatusCodeActionHelpers = Pick<StatusCodeHelpers, 'setStatusCode'>;

/**
 * Configures the HTTP success status code for an Action and exposes `this.setStatusCode(code)`
 * for dynamic runtime overrides inside `handle()` (e.g. `201 Created` vs `200 OK` on an upsert).
 *
 * Defaults to `200` for returning `Action(() => Type, ...)` and `204` for void `Action(...)`.
 * Pass no argument (`WithStatusCode()`) to keep the default while enabling `this.setStatusCode(...)`.
 */
export const WithStatusCode = <const Code extends StatusCode | undefined = undefined>(statusCode?: Code) =>
  createActionMixin<
    { readonly statusCode: Code },
    StatusCodeActionHelpers,
    [Code] extends [ContentlessStatusCode] ? 'void' : ActionTraitMode
  >((BaseClass) => {
    abstract class StatusCodeAction extends BaseClass {
      static override [ACTION_METADATA] = mergeActionMetadata(BaseClass[ACTION_METADATA], (current) => ({
        statusCode: statusCode ?? current.statusCode,
        addedTransports: appendActionTransport(current, 'rest'),
      }));
    }

    Object.defineProperties(StatusCodeAction.prototype, statusCodeHelperDescriptors);

    return StatusCodeAction;
  });

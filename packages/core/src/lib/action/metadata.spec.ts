import 'reflect-metadata';
import { describe, expect, it } from 'vitest';

import { Entity } from '../entity/entity.ts';

import { Action } from './action.ts';
import {
  extractPathParams,
  isContentlessStatusCode,
  type RestBinding,
  validateAction,
} from './metadata.ts';
import {
  WithBody,
  WithFullBody,
  WithHeaders,
  WithMethod,
  WithPath,
  WithPathParams,
  WithQuery,
  WithRoute,
} from './traits/index.ts';

class MetaUser extends Entity() {
  name!: string;
}

it('extractPathParams extracts simple, multiple, optional, and regex-constrained Hono path params', () => {
  expect(extractPathParams(undefined)).toEqual([]);
  expect(extractPathParams('/')).toEqual([]);
  expect(extractPathParams('/:id')).toEqual(['id']);
  expect(extractPathParams('/:orgId/users/:userId')).toEqual(['orgId', 'userId']);
  expect(extractPathParams('/:id{[0-9]+}/files/:name?')).toEqual(['id', 'name']);
  expect(extractPathParams('/:id{[a-z:]+}')).toEqual(['id']);
});

it('isContentlessStatusCode recognizes contentless HTTP status codes', () => {
  expect(isContentlessStatusCode(204)).toBe(true);
  expect(isContentlessStatusCode(205)).toBe(true);
  expect(isContentlessStatusCode(304)).toBe(true);
  expect(isContentlessStatusCode(200)).toBe(false);
  expect(isContentlessStatusCode(201)).toBe(false);
});

describe('validateAction and static rest bindings', () => {
  it('merges static rest bindings satisfying RestBinding<ThisAction>', () => {
    class CreateOrderAction extends Action.Returning(() => MetaUser, WithRoute('POST', '/:orgId')) {
      static rest = {
        orgId: 'path',
        dryRun: 'query',
        idempotencyKey: 'header',
        apiKey: { source: 'header', name: 'X-Api-Key' },
        name: { source: 'body', name: 'full_name' },
      } satisfies RestBinding<CreateOrderAction>;

      orgId!: string;
      dryRun!: boolean;
      idempotencyKey!: string;
      apiKey!: string;
      name!: string;

      async handle() {
        return MetaUser.create({ id: this.orgId, name: this.name });
      }
    }

    const metadata = validateAction(CreateOrderAction, {
      fields: ['orgId', 'dryRun', 'idempotencyKey', 'apiKey', 'name'],
    });

    expect(metadata.rest).toEqual({
      path: { orgId: 'orgId' },
      query: { dryRun: 'dryRun' },
      headers: {
        idempotencyKey: 'idempotency-key',
        apiKey: 'X-Api-Key',
      },
      body: { name: 'full_name' },
    });
  });

  it('validates well-formed actions including mapped path params and full-body bindings', () => {
    class ImportAction extends Action(
      WithRoute('POST', '/:tenantId/import'),
      WithPathParams({ tenant: 'tenantId' }),
      WithQuery('dryRun'),
      WithFullBody('payload'),
    ) {
      tenant!: string;
      dryRun!: boolean;
      payload!: Record<string, unknown>;

      handle() {
        // noop
      }
    }

    const metadata = validateAction(ImportAction, { fields: ['tenant', 'dryRun', 'payload'] });
    expect(metadata.rest.fullBody).toBe('payload');
    expect(metadata.rest.path).toEqual({ tenant: 'tenantId' });
  });

  it('throws on duplicate :param segments in path template', () => {
    class DuplicateParamAction extends Action(WithPath('/:id/items/:id')) {
      handle() {
        // noop
      }
    }

    expect(() => validateAction(DuplicateParamAction)).toThrow(/duplicate path parameter ":id"/);
  });

  it('throws when a path-bound field does not appear in the path template', () => {
    class MissingPathParamAction extends Action(WithPath('/:id'), WithPathParams('orgId')) {
      handle() {
        // noop
      }
    }

    expect(() => validateAction(MissingPathParamAction)).toThrow(/does not appear in path "\/:id"/);
  });

  it('throws when a field is bound to multiple REST sources', () => {
    class ConflictingTraitsAction extends Action(WithQuery('token'), WithHeaders('token')) {
      handle() {
        // noop
      }
    }

    expect(() => validateAction(ConflictingTraitsAction)).toThrow(
      /binds field "token" to multiple REST sources: "query" and "header"/,
    );

    class PathVsQueryAction extends Action(WithPath('/:id'), WithQuery('id')) {
      handle() {
        // noop
      }
    }

    expect(() => validateAction(PathVsQueryAction)).toThrow(/binds field "id" to multiple REST sources: "path" and "query"/);
  });

  it('throws when full-body binding is combined with individual body fields', () => {
    class MixedBodyAction extends Action(WithFullBody('payload'), WithBody('name')) {
      handle() {
        // noop
      }
    }

    expect(() => validateAction(MixedBodyAction)).toThrow(/cannot combine full-body field "payload"/);
  });

  it('throws when multiple static rest fields are marked full-body', () => {
    class DoubleFullBodyAction extends Action(WithMethod('POST')) {
      static rest = {
        a: 'full-body',
        b: 'full-body',
      } satisfies RestBinding<DoubleFullBodyAction>;

      a!: unknown;
      b!: unknown;

      handle() {
        // noop
      }
    }

    expect(() => validateAction(DoubleFullBodyAction)).toThrow(/cannot bind multiple fields .* as full-body/);
  });

  it('validates bound fields and :params against declared fields when supplied', () => {
    class MissingFieldAction extends Action(WithPath('/:id')) {
      handle() {
        // noop
      }
    }

    expect(() => validateAction(MissingFieldAction, { fields: ['name'] })).toThrow(
      /binds "id" as REST path, but no matching input field "id" is declared/,
    );

    class UnknownQueryFieldAction extends Action(WithQuery('ghost')) {
      handle() {
        // noop
      }
    }

    expect(() => validateAction(UnknownQueryFieldAction, { fields: ['name'] })).toThrow(
      /binds "ghost" as REST query, but no matching input field "ghost" is declared/,
    );
  });
});

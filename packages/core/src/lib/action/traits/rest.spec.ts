import 'reflect-metadata';
import { describe, expect, it } from 'vitest';

import { Entity } from '../../entity/index.ts';
import { PierkoObject } from '../../object/index.ts';
import { Resolver } from '../../resolver/index.ts';
import { Action } from '../action.ts';
import { getActionMetadata } from '../metadata.ts';

import { getActionRestBinding, WithBody, WithFullBody, WithHeaders, WithPathParams, WithQuery, WithREST } from './rest.ts';
import { getActionStatusCode } from './status-code.ts';

describe('REST binding action traits (WithPathParams, WithQuery, WithHeaders, WithBody, WithFullBody)', () => {
  it('binds field lists and explicit rename mappings with kebab-case header defaults and preserved explicit casing', () => {
    class RestBoundAction extends Action(
      WithPathParams('id'),
      WithPathParams({ organizationId: 'orgId' }),
      WithQuery('dryRun', 'expand'),
      WithQuery({ pageSize: 'page_size' }),
      WithHeaders('idempotencyKey'),
      WithHeaders({ apiKey: 'X-API-Key' }),
      WithBody('name'),
      WithBody({ displayName: 'display_name' }),
    ) {
      handle() {
        // noop
      }
    }

    expect(getActionRestBinding(getActionMetadata(RestBoundAction))).toEqual({
      pathParams: { id: 'id', organizationId: 'orgId' },
      query: { dryRun: 'dryRun', expand: 'expand', pageSize: 'page_size' },
      headers: { idempotencyKey: 'idempotency-key', apiKey: 'X-API-Key' },
      body: { name: 'name', displayName: 'display_name' },
    });
    expect(getActionMetadata(RestBoundAction).addedTransports).toEqual(['rest']);
  });

  it('binds a single field to the full JSON body via WithFullBody', () => {
    class FullBodyAction extends Action(WithFullBody('payload')) {
      handle() {
        // noop
      }
    }

    expect(getActionRestBinding(getActionMetadata(FullBodyAction)).fullBody).toBe('payload');
    expect(getActionMetadata(FullBodyAction).addedTransports).toEqual(['rest']);
  });

  it('supports bare WithREST() opt-in and groups method, path, statusCode, field bindings, and setStatusCode()', () => {
    class BareRestAction extends Action(WithREST()) {
      handle() {
        this.setStatusCode(202);
      }
    }

    expect(getActionMetadata(BareRestAction).addedTransports).toEqual(['rest']);
    const bareInstance = new BareRestAction();
    bareInstance.handle();
    expect(getActionStatusCode(bareInstance)).toBe(202);
    class GroupedRestAction extends Action(
      WithREST({
        method: 'POST',
        path: 'orgs/:orgId/items',
        statusCode: 202,
        pathParams: { organizationId: 'orgId' },
        query: ['dryRun', 'expand'],
        headers: ['idempotencyKey'],
        body: { displayName: 'display_name' },
      }),
    ) {
      handle() {
        // noop
      }
    }

    class GroupedFullBodyAction extends Action(
      WithREST({
        method: 'PUT',
        path: '/:id',
        pathParams: ['id'],
        headers: { apiKey: 'X-API-Key' },
        fullBody: 'payload',
      }),
    ) {
      created = false;

      handle() {
        if (this.created) {
          this.setStatusCode(201);
        }
      }
    }

    const groupedMeta = getActionMetadata(GroupedRestAction);
    expect(groupedMeta).toMatchObject({
      method: 'POST',
      path: '/orgs/:orgId/items',
      statusCode: 202,
      addedTransports: ['rest'],
    });
    expect(getActionRestBinding(groupedMeta)).toEqual({
      pathParams: { organizationId: 'orgId' },
      query: { dryRun: 'dryRun', expand: 'expand' },
      headers: { idempotencyKey: 'idempotency-key' },
      body: { displayName: 'display_name' },
    });

    expect(getActionMetadata(GroupedFullBodyAction)).toMatchObject({
      method: 'PUT',
      path: '/:id',
    });
    expect(getActionRestBinding(getActionMetadata(GroupedFullBodyAction))).toEqual({
      pathParams: { id: 'id' },
      query: {},
      headers: { apiKey: 'X-API-Key' },
      body: {},
      fullBody: 'payload',
    });

    const instance = new GroupedFullBodyAction();
    instance.created = true;
    instance.handle();
    expect(getActionStatusCode(instance)).toBe(201);
  });

  it('is restricted to Action targets (and void actions for contentless statusCode) at compile time', () => {
    class DummyDto extends PierkoObject {}

    // @ts-expect-error WithQuery is Action-only
    const _badResolver = () => Resolver(WithQuery('search'));

    // @ts-expect-error WithHeaders is Action-only
    const _badEntity = () => Entity(WithHeaders('authorization'));

    // @ts-expect-error WithREST({ statusCode: 204 }) requires a void Action
    const _badReturningRest = () => Action(() => DummyDto, WithREST({ statusCode: 204 }));

    expect(typeof _badResolver).toBe('function');
    expect(typeof _badEntity).toBe('function');
    expect(typeof _badReturningRest).toBe('function');
  });
});

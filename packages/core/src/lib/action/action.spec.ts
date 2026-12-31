import 'reflect-metadata';
import { describe, expect, expectTypeOf, it } from 'vitest';

import { Entity, WithTimestamps } from '../entity/index.ts';
import { PierkoObject } from '../object/index.ts';
import type { PierkoResolverTrait } from '../resolver/resolver.ts';

import { Action, BaseAction, isPierkoAction } from './action.ts';
import { getActionMetadata } from './metadata.ts';
import {
  WithBody,
  WithDefaultValue,
  WithDeprecated,
  WithHeaders,
  WithMethod,
  WithNullable,
  WithOperation,
  WithPath,
  WithPathParams,
  WithQuery,
  WithRoute,
  WithSchemaName,
  WithStatusCode,
} from './traits/index.ts';
import { getActionStatusCode } from './traits/status-code.ts';

class User extends Entity(WithTimestamps) {
  name!: string;
}

const makeUser = (id: string, name: string): User => Object.assign(new User(), { id, name });

class HealthStatus extends PierkoObject {
  ok!: boolean;
}

class EmptyResult extends PierkoObject {}

class PlainClass {
  value = 1;
}

describe('Action factory', () => {
  it('supports zero-trait void actions defaulting to status 204', async () => {
    class PingAction extends Action() {
      async handle() {
        // no return value
      }
    }

    expect(isPierkoAction(PingAction)).toBe(true);
    expect(isPierkoAction(PlainClass)).toBe(false);
    expect(isPierkoAction(null)).toBe(false);

    const action = new PingAction();
    expect(action).toBeInstanceOf(BaseAction);
    expect(await action.handle()).toBeUndefined();
    expect(getActionStatusCode(action)).toBe(204);

    const metadata = getActionMetadata(PingAction);
    expect(metadata.statusCode).toBeUndefined();
    expect(metadata.returnType).toBeUndefined();
    expect(metadata.nullable).toBeUndefined();
    expect(metadata.path).toBeUndefined();
  });

  it('allows overriding 204 default on void actions and supports defaultStatusCode fallback in getActionStatusCode', () => {
    class PlainVoidAction extends Action() {
      handle() {
        // noop
      }
    }

    expect(getActionStatusCode(new PlainVoidAction(), 202)).toBe(202);

    class TriggerJobAction extends Action(WithMethod('POST'), WithPath('/jobs/sync'), WithStatusCode(202)) {
      handle() {
        // fire and forget
      }
    }

    const metadata = getActionMetadata(TriggerJobAction);
    expect(metadata.method).toBe('POST');
    expect(metadata.path).toBe('/jobs/sync');
    expect(metadata.statusCode).toBe(202);
    expect(getActionStatusCode(new TriggerJobAction(), 200)).toBe(202);
  });

  it('supports returning entities, entity arrays, PierkoObjects, and object arrays via Action(() => Type, ...traits)', async () => {
    class GetUserAction extends Action(() => User, WithRoute('GET', '/:id')) {
      id!: string;

      async handle() {
        return makeUser(this.id, 'Sam');
      }
    }

    class ListUsersAction extends Action(() => [User], WithMethod('GET')) {
      async handle() {
        return [makeUser('1', 'Sam')];
      }
    }

    class HealthCheckAction extends Action(() => HealthStatus, WithMethod('GET'), WithPath('health')) {
      handle() {
        return HealthStatus.create({ ok: true });
      }
    }

    class HealthHistoryAction extends Action(() => [HealthStatus]) {
      handle() {
        return [HealthStatus.create({ ok: true })];
      }
    }

    const getUser = new GetUserAction();
    getUser.id = 'u-1';
    expect(getUser).toBeInstanceOf(BaseAction);
    const user = await getUser.handle();
    expectTypeOf(user).toEqualTypeOf<User>();
    expect(user.id).toBe('u-1');

    const listUsers = await new ListUsersAction().handle();
    expectTypeOf(listUsers).toEqualTypeOf<Array<User>>();
    expect(listUsers).toHaveLength(1);

    const health = new HealthCheckAction().handle();
    expectTypeOf(health).toEqualTypeOf<HealthStatus>();
    expect(health.ok).toBe(true);

    const history = new HealthHistoryAction().handle();
    expectTypeOf(history).toEqualTypeOf<Array<HealthStatus>>();
    expect(history).toHaveLength(1);

    expect(getActionMetadata(GetUserAction)).toMatchObject({
      method: 'GET',
      path: '/:id',
    });
    expect(getActionStatusCode(getUser)).toBe(200);
    expect(getActionMetadata(GetUserAction).returnType?.()).toBe(User);
    expect(getActionMetadata(ListUsersAction).returnType?.()).toEqual([User]);
    expect(getActionMetadata(HealthCheckAction).path).toBe('/health');
  });

  it('supports WithNullable() at both runtime metadata and handle() return type levels', async () => {
    class FindUserAction extends Action(() => User, WithPath('/:id'), WithNullable()) {
      id!: string;

      async handle() {
        return this.id === '1' ? makeUser('1', 'Sam') : null;
      }
    }

    const action = new FindUserAction();
    action.id = 'missing';

    const missing = await action.handle();
    expectTypeOf(missing).toEqualTypeOf<User | null>();
    expect(missing).toBeNull();

    action.id = '1';
    const found = await action.handle();
    expect(found).not.toBeNull();
    expect(found?.id).toBe('1');
    expect(getActionMetadata(FindUserAction).nullable).toBe(true);
  });

  it('supports explicit status code via WithStatusCode and runtime override via setStatusCode()', async () => {
    class UpsertUserAction extends Action(() => User, WithRoute('PUT', '/:id'), WithStatusCode(200)) {
      id!: string;
      created = false;

      async handle() {
        if (this.created) {
          this.setStatusCode(201);
        }

        return makeUser(this.id, 'Sam');
      }
    }

    const updated = new UpsertUserAction();
    updated.id = '1';
    await updated.handle();
    expect(getActionStatusCode(updated)).toBe(200);

    const created = new UpsertUserAction();
    created.id = '2';
    created.created = true;
    await created.handle();
    expect(getActionStatusCode(created)).toBe(201);
  });

  it('throws if setStatusCode(204) is called at runtime on a Returning action', async () => {
    class BadRuntimeStatusAction extends Action(() => User, WithStatusCode()) {
      async handle() {
        this.setStatusCode(204);
        return makeUser('1', 'Sam');
      }
    }

    await expect(new BadRuntimeStatusAction().handle()).rejects.toThrow(/cannot use contentless status code 204/);
  });

  it('keeps metadata isolated across actions sharing base traits', () => {
    const PostBase = Action(WithMethod('POST'), WithHeaders('authorization'));

    class ActionA extends PostBase {
      handle() {
        // noop
      }
    }

    class ActionB extends Action(WithMethod('DELETE'), WithPath('/:id')) {
      handle() {
        // noop
      }
    }

    expect(getActionMetadata(ActionA)).toMatchObject({
      method: 'POST',
      rest: { headers: { authorization: 'authorization' } },
    });
    expect(getActionMetadata(ActionB)).toMatchObject({
      method: 'DELETE',
      path: '/:id',
    });
    expect(getActionMetadata(ActionB).rest).toBeUndefined();

    const baseMetadata = getActionMetadata(BaseAction);
    expect(baseMetadata.method).toBeUndefined();
    expect(baseMetadata.path).toBeUndefined();
    expect(baseMetadata.statusCode).toBeUndefined();
  });

  it('composes route, operation, schema, and REST binding traits', () => {
    class CreateOrderAction extends Action(
      () => User,
      WithRoute('POST', '/:orgId/orders'),
      WithOperation('mutation'),
      WithStatusCode(201),
      WithPathParams({ organizationId: 'orgId' }),
      WithQuery('dryRun', 'expand'),
      WithHeaders('idempotencyKey'),
      WithHeaders({ apiKey: 'X-API-Key' }),
      WithBody({ displayName: 'display_name' }),
      WithSchemaName('createOrgOrder'),
      WithDeprecated('Use createOrderV2 instead'),
      WithDefaultValue(null),
    ) {
      organizationId!: string;
      dryRun!: boolean;
      expand!: string;
      idempotencyKey!: string;
      apiKey!: string;
      displayName!: string;

      async handle() {
        return User.create({ id: '1', name: this.displayName });
      }
    }

    const metadata = getActionMetadata(CreateOrderAction);
    expect(metadata).toMatchObject({
      method: 'POST',
      path: '/:orgId/orders',
      operation: 'mutation',
      statusCode: 201,
      schemaName: 'createOrgOrder',
      deprecationReason: 'Use createOrderV2 instead',
      defaultValue: null,
      rest: {
        pathParams: { organizationId: 'orgId' },
        query: { dryRun: 'dryRun', expand: 'expand' },
        headers: {
          idempotencyKey: 'idempotency-key',
          apiKey: 'X-API-Key',
        },
        body: { displayName: 'display_name' },
      },
    });
  });
});

describe('Action compile-time type safety', () => {
  it('enforces return classes, handle return types, trait modes, and trait targets at compile time', () => {
    // 1. Non-PierkoObject / non-Entity classes are rejected in Action(() => ...)
    // @ts-expect-error String is not typeof PierkoObject | typeof BaseEntity
    Action(() => String);
    // @ts-expect-error PlainClass is not typeof PierkoObject | typeof BaseEntity
    Action(() => PlainClass);

    // 2. Entity & Resolver traits cannot be passed to Action
    const resolverOnlyTrait = ((base) => base) as PierkoResolverTrait;
    // @ts-expect-error WithTimestamps is an entity trait, not an action trait
    Action(WithTimestamps);
    // @ts-expect-error PierkoResolverTrait is a resolver trait, not an action trait
    Action(resolverOnlyTrait);

    // 3. Return-only traits cannot be used on void actions
    // @ts-expect-error WithNullable requires a returning Action
    Action(WithNullable());
    // @ts-expect-error WithDefaultValue requires a returning Action
    Action(WithDefaultValue(null));

    // 4. Contentless status codes cannot be used on returning actions
    // @ts-expect-error WithStatusCode(204) requires a void Action
    const _badReturningStatus = () => Action(() => User, WithStatusCode(204));
    void _badReturningStatus;

    // 5. Returning invalid value from Action(() => User) fails typecheck
    class BadUserReturn extends Action(() => User) {
      // @ts-expect-error string is not assignable to User
      async handle() {
        return 'hello';
      }
    }

    // 6. Returning string from an empty PierkoObject subclass fails typecheck (instance brand!)
    class BadEmptyObjectReturn extends Action(() => EmptyResult) {
      // @ts-expect-error string is not assignable to EmptyResult
      async handle() {
        return 'hello';
      }
    }

    // 7. Returning null without WithNullable() fails typecheck
    class BadNullReturn extends Action(() => User) {
      // @ts-expect-error null is not assignable to User without WithNullable()
      async handle() {
        return null;
      }
    }

    // 8. Returning a value from void Action() fails typecheck
    class BadVoidReturn extends Action() {
      // @ts-expect-error Promise<string> is not assignable to Awaitable<void>
      async handle() {
        return 'unexpected';
      }
    }

    expect([BadUserReturn, BadEmptyObjectReturn, BadNullReturn, BadVoidReturn]).toBeDefined();
  });
});

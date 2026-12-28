import 'reflect-metadata';
import { describe, expect, it } from 'vitest';

import { Action, WithPath, WithRoute } from '../action/index.ts';
import { Entity, Property } from '../entity/index.ts';
import { UnauthorizedError } from '../errors.ts';
import { createPierkoApp } from '../main.ts';
import { PierkoObject } from '../object/index.ts';
import { Resolver } from '../resolver/index.ts';

import { getResolverGuards, type GuardContext, type PierkoGuard, WithGuards } from './guards.ts';

class SecretReport extends PierkoObject {
  @Property(() => String)
  summary!: string;
}

describe('WithGuards', () => {
  it('collects stacked resolver guards in declaration order along the prototype chain', () => {
    const g1: PierkoGuard = () => true;
    const g2: PierkoGuard = () => true;
    const g3: PierkoGuard = () => true;

    class GuardedResolver extends Resolver(WithGuards(g1, g2), WithGuards(g3)) {}

    expect(getResolverGuards(GuardedResolver)).toEqual([g1, g2, g3]);
  });

  it('runs guards in Resolver -> Action -> handle() order across both REST and GraphQL with structured errors', async () => {
    const executionLog: Array<string> = [];

    const requireBearer: PierkoGuard = ({ request, transport }) => {
      executionLog.push(`resolver:${transport}`);
      const auth = request?.headers.get('authorization');

      if (!auth?.startsWith('Bearer ')) {
        throw new UnauthorizedError('Missing bearer token');
      }
    };

    const requireAdmin: PierkoGuard = ({ action, request, transport }: GuardContext) => {
      executionLog.push(`action:${transport}:${(action as { scope?: string }).scope ?? 'none'}`);
      return request?.headers.get('x-role') === 'admin';
    };

    class GetSecretReportAction extends Action.Returning(
      () => SecretReport,
      WithRoute('GET', '/report'),
      WithGuards(requireAdmin),
    ) {
      @Property(() => String, { defaultValue: 'global' })
      scope!: string;

      handle() {
        executionLog.push(`handle:${this.scope}`);
        return SecretReport.create({ summary: `secret:${this.scope}` });
      }
    }

    class AdminResolver extends Resolver(WithPath('/api/v1/admin'), WithGuards(requireBearer)) {
      getSecretReport = GetSecretReportAction;
    }

    const app = await createPierkoApp({
      router: { resolvers: [AdminResolver] },
    });

    // 1. REST: missing Authorization header -> 401 from resolver guard
    const unauthRest = await app.request('/api/v1/admin/report');
    expect(unauthRest.status).toBe(401);
    expect(await unauthRest.json()).toMatchObject({ code: 'UNAUTHORIZED', error: 'Missing bearer token' });
    expect(executionLog).toEqual(['resolver:rest']);

    // 2. REST: valid bearer, non-admin -> 403 from action guard returning false
    executionLog.length = 0;
    const forbiddenRest = await app.request('/api/v1/admin/report?scope=eu', {
      headers: { authorization: 'Bearer tok', 'x-role': 'viewer' },
    });
    expect(forbiddenRest.status).toBe(403);
    expect(await forbiddenRest.json()).toMatchObject({ code: 'FORBIDDEN' });
    expect(executionLog).toEqual(['resolver:rest', 'action:rest:eu']);

    // 3. REST: authorized admin -> 200
    executionLog.length = 0;
    const okRest = await app.request('/api/v1/admin/report?scope=eu', {
      headers: { authorization: 'Bearer tok', 'x-role': 'admin' },
    });
    expect(okRest.status).toBe(200);
    expect(await okRest.json()).toEqual({ summary: 'secret:eu' });
    expect(executionLog).toEqual(['resolver:rest', 'action:rest:eu', 'handle:eu']);

    // 4. GraphQL: missing Authorization -> structured UNAUTHORIZED GraphQL error
    executionLog.length = 0;
    const unauthGqlRes = await app.request('/graphql', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ query: '{ getSecretReport(scope: "us") { summary } }' }),
    });
    const unauthGql = (await unauthGqlRes.json()) as {
      errors?: Array<{ message: string; extensions?: Record<string, unknown> }>;
    };
    expect(unauthGql.errors?.[0]).toMatchObject({
      message: 'Missing bearer token',
      extensions: { code: 'UNAUTHORIZED', statusCode: 401 },
    });
    expect(executionLog).toEqual(['resolver:graphql']);

    // 5. GraphQL: valid bearer, non-admin -> structured FORBIDDEN GraphQL error
    executionLog.length = 0;
    const forbiddenGqlRes = await app.request('/graphql', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer tok', 'x-role': 'viewer' },
      body: JSON.stringify({ query: '{ getSecretReport(scope: "us") { summary } }' }),
    });
    const forbiddenGql = (await forbiddenGqlRes.json()) as { errors?: Array<{ extensions?: Record<string, unknown> }> };
    expect(forbiddenGql.errors?.[0]?.extensions).toMatchObject({ code: 'FORBIDDEN', statusCode: 403 });
    expect(executionLog).toEqual(['resolver:graphql', 'action:graphql:us']);

    // 6. GraphQL: valid bearer + admin -> succeeds
    executionLog.length = 0;
    const okGqlRes = await app.request('/graphql', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer tok', 'x-role': 'admin' },
      body: JSON.stringify({ query: '{ getSecretReport(scope: "us") { summary } }' }),
    });
    expect(await okGqlRes.json()).toEqual({
      data: { getSecretReport: { summary: 'secret:us' } },
    });
    expect(executionLog).toEqual(['resolver:graphql', 'action:graphql:us', 'handle:us']);
  });

  it('enforces Resolver/Action-only target typing at compile time', () => {
    const noopGuard: PierkoGuard = () => true;

    // @ts-expect-error WithGuards is for Resolvers and Actions, not Entities
    const _badEntityGuards = () => Entity(WithGuards(noopGuard));

    expect(typeof _badEntityGuards).toBe('function');
  });
});

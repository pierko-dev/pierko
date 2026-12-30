import 'reflect-metadata';
import { describe, expect, it } from 'vitest';

import { Action, getActionMetadata, WithRoute } from '../action/index.ts';
import { Entity, Property } from '../entity/index.ts';
import { createPierkoApp } from '../main.ts';
import { PierkoObject } from '../object/index.ts';
import { Resolver } from '../resolver/index.ts';

import { getResolverResponseHeaders, WithCacheControl, WithResponseHeaders } from './response.ts';

class CachedReport extends PierkoObject {
  @Property(() => String)
  summary!: string;
}

describe('WithResponseHeaders and WithCacheControl', () => {
  it('merges static headers and formats Cache-Control directives on Actions', () => {
    class CachedAction extends Action.Returning(
      () => CachedReport,
      WithRoute('GET', '/cached'),
      WithResponseHeaders({ 'X-App': 'pierko', 'X-Override': 'initial' }),
      WithResponseHeaders({ 'x-override': 'final' }),
      WithCacheControl({
        public: true,
        maxAge: 60,
        sMaxAge: 300,
        staleWhileRevalidate: 120,
        mustRevalidate: true,
        immutable: true,
      }),
    ) {
      handle() {
        return CachedReport.create({ summary: 'cached' });
      }
    }

    expect(getActionMetadata(CachedAction).responseHeaders).toEqual({
      'x-app': 'pierko',
      'x-override': 'final',
      'cache-control': 'public, must-revalidate, immutable, max-age=60, s-maxage=300, stale-while-revalidate=120',
    });

    class PrivateNoStoreAction extends Action(WithCacheControl({ private: true, noCache: true, noStore: true })) {
      handle() {
        // noop
      }
    }
    expect(getActionMetadata(PrivateNoStoreAction).responseHeaders?.['cache-control']).toBe(
      'private, no-cache, no-store',
    );

    class StringCacheAction extends Action(WithCacheControl('  no-store  ')) {
      handle() {
        // noop
      }
    }
    expect(getActionMetadata(StringCacheAction).responseHeaders?.['cache-control']).toBe('no-store');
  });

  it('rejects invalid WithCacheControl directives', () => {
    expect(() => WithCacheControl('')).toThrow('requires a non-empty Cache-Control directive');
    expect(() => WithCacheControl({})).toThrow('requires at least one Cache-Control directive');
    expect(() => WithCacheControl({ public: true, private: true })).toThrow('cannot specify both "public" and "private"');
  });

  it('supports Resolver-level headers with Action-level overrides on REST responses (including 204)', async () => {
    class ReportAction extends Action.Returning(
      () => CachedReport,
      WithRoute('GET', '/report'),
      WithResponseHeaders({ 'X-Powered-By': 'Pierko', 'X-Layer': 'action' }),
      WithCacheControl({ private: true, maxAge: 30 }),
    ) {
      handle() {
        return CachedReport.create({ summary: 'ok' });
      }
    }

    class AckWebhookAction extends Action(WithRoute('POST', '/webhook'), WithResponseHeaders({ 'X-Webhook-Ack': '1' })) {
      handle() {
        // noop -> 204
      }
    }

    class ReportsResolver extends Resolver(
      WithResponseHeaders({ 'X-Service': 'reports', 'X-Layer': 'resolver' }),
      WithCacheControl({ public: true, maxAge: 120 }),
    ) {
      getReport = ReportAction;
      webhook = AckWebhookAction;
    }

    expect(getResolverResponseHeaders(ReportsResolver)).toEqual({
      'x-service': 'reports',
      'x-layer': 'resolver',
      'cache-control': 'public, max-age=120',
    });

    const app = await createPierkoApp({
      router: { resolvers: [ReportsResolver], graphql: false },
    });

    const reportRes = await app.request('/reports/report');
    expect(reportRes.status).toBe(200);
    expect(reportRes.headers.get('x-service')).toBe('reports');
    expect(reportRes.headers.get('x-powered-by')).toBe('Pierko');
    expect(reportRes.headers.get('x-layer')).toBe('action');
    expect(reportRes.headers.get('cache-control')).toBe('private, max-age=30');

    const webhookRes = await app.request('/reports/webhook', { method: 'POST' });
    expect(webhookRes.status).toBe(204);
    expect(webhookRes.headers.get('x-service')).toBe('reports');
    expect(webhookRes.headers.get('x-webhook-ack')).toBe('1');
    expect(webhookRes.headers.get('cache-control')).toBe('public, max-age=120');
  });

  it('enforces Resolver/Action-only target typing at compile time', () => {
    // @ts-expect-error WithResponseHeaders is for Resolvers and Actions, not Entities
    const _badEntityHeaders = () => Entity(WithResponseHeaders({ 'x-test': '1' }));

    // @ts-expect-error WithCacheControl is for Resolvers and Actions, not Entities
    const _badEntityCache = () => Entity(WithCacheControl({ noStore: true }));

    expect(typeof _badEntityHeaders).toBe('function');
    expect(typeof _badEntityCache).toBe('function');
  });
});

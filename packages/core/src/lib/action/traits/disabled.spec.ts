import 'reflect-metadata';
import { describe, expect, it, vi } from 'vitest';

import { Entity } from '../../entity/index.ts';
import { createPierkoApp } from '../../main.ts';
import { Resolver } from '../../resolver/index.ts';
import { WithTransports } from '../../traits/index.ts';
import { Action } from '../action.ts';
import { getActionMetadata, validateAction } from '../metadata.ts';

import { DisabledAction } from './disabled.ts';
import { WithGraphQL } from './graphql.ts';
import { WithREST } from './rest.ts';

describe('DisabledAction', () => {
  it('marks an action as disabled and passes validation', () => {
    class WorkInProgressAction extends Action(DisabledAction) {
      handle() {
        // noop
      }
    }

    const metadata = validateAction(WorkInProgressAction);
    expect(metadata.disabled).toBe(true);
  });

  it('cannot be overridden by WithTransports(...), WithREST(...), or WithGraphQL(...) in any order', () => {
    class DisabledThenTransports extends Action(DisabledAction, WithTransports('rest')) {
      handle() {
        // noop
      }
    }

    class TransportsThenDisabled extends Action(WithTransports('rest'), DisabledAction) {
      handle() {
        // noop
      }
    }

    class DisabledThenRest extends Action(DisabledAction, WithREST({ method: 'GET', path: '/test' })) {
      handle() {
        // noop
      }
    }

    class DisabledThenGraphql extends Action(DisabledAction, WithGraphQL({ operation: 'query' })) {
      handle() {
        // noop
      }
    }

    expect(getActionMetadata(DisabledThenTransports).disabled).toBe(true);
    expect(getActionMetadata(TransportsThenDisabled).disabled).toBe(true);
    expect(getActionMetadata(DisabledThenRest).disabled).toBe(true);
    expect(getActionMetadata(DisabledThenGraphql).disabled).toBe(true);
  });

  it('skips routing and emits a console warning during resolver discovery', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    try {
      class DraftAction extends Action(DisabledAction) {
        handle() {
          // noop
        }
      }

      class DraftResolver extends Resolver() {
        draft = DraftAction;
      }

      const app = await createPierkoApp({
        router: { resolvers: [DraftResolver] },
      });

      expect(warnSpy).toHaveBeenCalledWith(
        '[pierko] Action "DraftResolver.draft" is marked with DisabledAction and is not bound to any transport.',
      );
      expect((await app.request('/draft')).status).toBe(404);
      expect((await app.request('/graphql', { method: 'POST' })).status).toBe(404);
    } finally {
      warnSpy.mockRestore();
    }
  });

  it('is restricted to Action targets at compile time', () => {
    // @ts-expect-error DisabledAction is Action-only
    const _badResolver = () => Resolver(DisabledAction);

    // @ts-expect-error DisabledAction is Action-only
    const _badEntity = () => Entity(DisabledAction);

    expect(typeof _badResolver).toBe('function');
    expect(typeof _badEntity).toBe('function');
  });
});

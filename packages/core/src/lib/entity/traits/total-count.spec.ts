import 'reflect-metadata';
import { describe, expect, it } from 'vitest';

import { Action } from '../../action/index.ts';
import { Resolver } from '../../resolver/index.ts';
import { Entity } from '../entity.ts';
import { Property } from '../property.ts';

import { WithTimestamps } from './timestamps.ts';
import { getEntityTotalCount, WithTotalCount } from './total-count.ts';

describe('WithTotalCount', () => {
  it('stores per-entity totalCount config, defaults to true when called with no args, and lets derived classes override', () => {
    class FeedItem extends Entity(WithTimestamps, WithTotalCount(false)) {
      @Property(() => String)
      body!: string;
    }

    class NullableAuditLog extends Entity(WithTotalCount('nullable')) {
      @Property(() => String)
      event!: string;
    }

    class ReEnabledEntity extends Entity(WithTotalCount(false), WithTotalCount()) {}

    class PlainEntity extends Entity() {}

    expect(getEntityTotalCount(FeedItem)).toBe(false);
    expect(getEntityTotalCount(NullableAuditLog)).toBe('nullable');
    expect(getEntityTotalCount(ReEnabledEntity)).toBe(true);
    expect(getEntityTotalCount(PlainEntity)).toBeUndefined();
  });

  it('is restricted to Entity targets at compile time', () => {
    // @ts-expect-error WithTotalCount is an Entity-only trait
    const _badAction = () => Action(WithTotalCount(false));

    // @ts-expect-error WithTotalCount is an Entity-only trait
    const _badResolver = () => Resolver(WithTotalCount(false));

    expect(typeof _badAction).toBe('function');
    expect(typeof _badResolver).toBe('function');
  });
});

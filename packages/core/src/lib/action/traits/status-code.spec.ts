import 'reflect-metadata';
import { describe, expect, it } from 'vitest';

import { Entity } from '../../entity/index.ts';
import { PierkoObject } from '../../object/index.ts';
import { Resolver } from '../../resolver/index.ts';
import { Action, getActionStatusCode } from '../action.ts';
import { getActionMetadata } from '../metadata.ts';

import { WithStatusCode } from './status-code.ts';

class CreatedDto extends PierkoObject {}

describe('WithStatusCode', () => {
  it('sets explicit status codes on void and returning actions, with rightmost trait winning', () => {
    class AcceptedAction extends Action(WithStatusCode(202)) {
      handle() {
        // noop
      }
    }

    expect(getActionMetadata(AcceptedAction)).toMatchObject({
      statusCode: 202,
      hasExplicitStatusCode: true,
    });
    expect(getActionStatusCode(new AcceptedAction())).toBe(202);

    class OverriddenReturningAction extends Action.Returning(() => CreatedDto, WithStatusCode(204), WithStatusCode(201)) {
      handle() {
        return CreatedDto.create({});
      }
    }

    expect(getActionMetadata(OverriddenReturningAction)).toMatchObject({
      statusCode: 201,
      hasExplicitStatusCode: true,
    });
  });

  it('rejects contentless status codes (204/205/304) on Action.Returning(...)', () => {
    expect(() => Action.Returning(() => CreatedDto, WithStatusCode(204))).toThrow(
      /cannot be combined with contentless status code 204/,
    );
    expect(() => Action.Returning(() => CreatedDto, WithStatusCode(205))).toThrow(
      /cannot be combined with contentless status code 205/,
    );
    expect(() => Action.Returning(() => CreatedDto, WithStatusCode(304))).toThrow(
      /cannot be combined with contentless status code 304/,
    );
  });

  it('is restricted to Action targets at compile time', () => {
    // @ts-expect-error WithStatusCode is Action-only
    const _badResolver = () => Resolver(WithStatusCode(201));

    // @ts-expect-error WithStatusCode is Action-only
    const _badEntity = () => Entity(WithStatusCode(201));

    expect(typeof _badResolver).toBe('function');
    expect(typeof _badEntity).toBe('function');
  });
});

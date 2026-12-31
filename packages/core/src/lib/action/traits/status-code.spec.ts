import 'reflect-metadata';
import type { StatusCode } from 'hono/utils/http-status';
import { describe, expect, it } from 'vitest';

import { Entity } from '../../entity/index.ts';
import { PierkoObject } from '../../object/index.ts';
import { Resolver } from '../../resolver/index.ts';
import { Action } from '../action.ts';
import { getActionMetadata } from '../metadata.ts';

import { getActionStatusCode, WithStatusCode } from './status-code.ts';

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
      addedTransports: ['rest'],
    });
    expect(getActionStatusCode(new AcceptedAction())).toBe(202);

    class OverriddenReturningAction extends Action(() => CreatedDto, WithStatusCode(202), WithStatusCode(201)) {
      handle() {
        return CreatedDto.create({});
      }
    }

    expect(getActionMetadata(OverriddenReturningAction).statusCode).toBe(201);
  });

  it('supports WithStatusCode() with no argument for dynamic setStatusCode(...) overrides', () => {
    class DynamicStatusAction extends Action(() => CreatedDto, WithStatusCode()) {
      created = false;

      handle() {
        if (this.created) {
          this.setStatusCode(201);
        }

        return CreatedDto.create({});
      }
    }

    expect(getActionMetadata(DynamicStatusAction).statusCode).toBeUndefined();
    expect(getActionMetadata(DynamicStatusAction).addedTransports).toEqual(['rest']);

    const defaultInstance = new DynamicStatusAction();
    defaultInstance.handle();
    expect(getActionStatusCode(defaultInstance)).toBe(200);

    const createdInstance = new DynamicStatusAction();
    createdInstance.created = true;
    createdInstance.handle();
    expect(getActionStatusCode(createdInstance)).toBe(201);
  });

  it('rejects contentless status codes (204/205/304) on returning Actions at compile time and runtime', () => {
    // @ts-expect-error contentless status code 204 requires a void Action
    expect(() => Action(() => CreatedDto, WithStatusCode(204))).toThrow(
      /cannot be combined with contentless status code 204/,
    );
    // @ts-expect-error contentless status code 205 requires a void Action
    expect(() => Action(() => CreatedDto, WithStatusCode(205))).toThrow(
      /cannot be combined with contentless status code 205/,
    );
    // @ts-expect-error contentless status code 304 requires a void Action
    expect(() => Action(() => CreatedDto, WithStatusCode(304))).toThrow(
      /cannot be combined with contentless status code 304/,
    );

    const getDynamicContentless = (): StatusCode => 204;
    expect(() => Action(() => CreatedDto, WithStatusCode(getDynamicContentless()))).toThrow(
      /cannot be combined with contentless status code 204/,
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

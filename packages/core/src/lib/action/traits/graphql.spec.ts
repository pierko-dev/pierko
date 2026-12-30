import 'reflect-metadata';
import { describe, expect, it } from 'vitest';

import { Entity, Property } from '../../entity/index.ts';
import { Resolver } from '../../resolver/index.ts';
import { Action } from '../action.ts';
import { getActionMetadata, validateAction } from '../metadata.ts';

import { WithGraphQLInput, WithOperation } from './graphql.ts';

describe('WithGraphQLInput', () => {
  it('stores default, disabled, and custom GraphQL input options on action metadata', () => {
    class WrappedAction extends Action(WithGraphQLInput()) {
      handle() {
        // noop
      }
    }

    class FlatAction extends Action(WithGraphQLInput(false)) {
      handle() {
        // noop
      }
    }

    class CustomAction extends Action(
      WithGraphQLInput({ name: 'CustomUpdateInput', argName: 'data', separate: ['id'], nullable: true }),
    ) {
      @Property(() => String)
      id!: string;

      @Property(() => String, { nullable: true })
      name?: string | null;

      handle() {
        // noop
      }
    }

    class PathParamsSeparateAction extends Action(WithGraphQLInput({ separate: 'pathParams' })) {
      handle() {
        // noop
      }
    }

    expect(getActionMetadata(WrappedAction).graphqlInput).toEqual({});
    expect(getActionMetadata(FlatAction).graphqlInput).toBe(false);
    expect(getActionMetadata(PathParamsSeparateAction).graphqlInput).toEqual({ separate: 'pathParams' });
    expect(getActionMetadata(CustomAction).graphqlInput).toEqual({
      name: 'CustomUpdateInput',
      argName: 'data',
      separate: ['id'],
      nullable: true,
    });
    expect(() => validateAction(PathParamsSeparateAction, { fields: ['id'] })).not.toThrow();
    expect(() => validateAction(CustomAction, { fields: ['id', 'name'] })).not.toThrow();
  });

  it('rejects unknown fields in separate during validateAction()', () => {
    class InvalidSeparateAction extends Action(WithGraphQLInput({ separate: ['missingField'] })) {
      @Property(() => String)
      name!: string;

      handle() {
        // noop
      }
    }

    expect(() => validateAction(InvalidSeparateAction, { fields: ['name'] })).toThrow(
      'Action "InvalidSeparateAction" configures a separate GraphQL arg "missingField", but no matching input field "missingField" is declared.',
    );
  });
});

describe('WithOperation', () => {
  it('sets explicit GraphQL operation type on Actions and restricts target to Actions at compile time', () => {
    class QueryAction extends Action(WithOperation('query')) {
      handle() {
        // noop
      }
    }

    class MutationAction extends Action(WithOperation('mutation')) {
      handle() {
        // noop
      }
    }

    expect(getActionMetadata(QueryAction).operation).toBe('query');
    expect(getActionMetadata(MutationAction).operation).toBe('mutation');

    // @ts-expect-error WithOperation is Action-only
    const _badResolver = () => Resolver(WithOperation('query'));

    // @ts-expect-error WithOperation is Action-only
    const _badEntity = () => Entity(WithOperation('mutation'));

    expect(typeof _badResolver).toBe('function');
    expect(typeof _badEntity).toBe('function');
  });
});

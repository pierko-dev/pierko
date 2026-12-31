import 'reflect-metadata';
import { describe, expect, it } from 'vitest';

import { Entity, Property } from '../../entity/index.ts';
import { createPierkoApp } from '../../main.ts';
import { PierkoObject } from '../../object/index.ts';
import { Resolver } from '../../resolver/index.ts';
import { Action } from '../action.ts';
import { getActionMetadata, validateAction } from '../metadata.ts';

import { WithGraphQL, WithGraphQLInput, WithOperation } from './graphql.ts';

class GraphqlItem extends PierkoObject {
  @Property(() => String)
  title!: string;
}

describe('WithGraphQL', () => {
  it('supports bare WithGraphQL() opt-in and groups operation, input, name, and defaultValue in one trait', () => {
    class BareGraphqlAction extends Action(WithGraphQL()) {
      handle() {
        // noop
      }
    }

    class ConfiguredGraphqlAction extends Action(
      () => GraphqlItem,
      WithGraphQL({
        operation: 'mutation',
        input: { name: 'CreateGraphqlItemInput', argName: 'data', separate: ['id'], nullable: false },
        name: 'createCustomItem',
        defaultValue: null,
      }),
    ) {
      @Property(() => String)
      id!: string;

      @Property(() => String)
      title!: string;

      handle() {
        return GraphqlItem.create({ title: `${this.id}:${this.title}` });
      }
    }

    class FlatOverrideAction extends Action(
      WithGraphQL({ operation: 'mutation', name: 'publishItem', input: { name: 'IgnoredInput' } }),
      WithGraphQL({ input: false }),
    ) {
      handle() {
        // noop
      }
    }

    expect(getActionMetadata(BareGraphqlAction)).toMatchObject({
      addedTransports: ['graphql'],
    });
    expect(getActionMetadata(ConfiguredGraphqlAction)).toMatchObject({
      operation: 'mutation',
      graphqlInput: { name: 'CreateGraphqlItemInput', argName: 'data', separate: ['id'], nullable: false },
      schemaName: 'createCustomItem',
      defaultValue: null,
      addedTransports: ['graphql'],
    });
    expect(getActionMetadata(FlatOverrideAction)).toMatchObject({
      operation: 'mutation',
      schemaName: 'publishItem',
      graphqlInput: false,
      addedTransports: ['graphql'],
    });
    expect(() => validateAction(ConfiguredGraphqlAction, { fields: ['id', 'title'] })).not.toThrow();
  });

  it('exposes actions configured via WithGraphQL(...) even when defaults.transports is empty', async () => {
    class RenameItemAction extends Action(
      () => GraphqlItem,
      WithGraphQL({
        operation: 'mutation',
        name: 'renameItem',
        input: { name: 'RenameItemPayload', argName: 'payload', separate: ['id'] },
      }),
    ) {
      @Property(() => String)
      id!: string;

      @Property(() => String)
      title!: string;

      handle() {
        return GraphqlItem.create({ title: `${this.id}:${this.title}` });
      }
    }

    class ItemGraphqlResolver extends Resolver() {
      updateTitle = RenameItemAction;
    }

    const app = await createPierkoApp({
      defaults: { transports: [] },
      router: { resolvers: [ItemGraphqlResolver] },
    });

    // GraphQL-only opt-in -> REST is not mounted
    expect((await app.request('/item-graphql', { method: 'POST' })).status).toBe(404);

    const response = await app.request('/graphql', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        query: 'mutation { renameItem(id: "42", payload: { title: "Updated" }) { title } }',
      }),
    });
    expect(await response.json()).toEqual({
      data: { renameItem: { title: '42:Updated' } },
    });
  });

  it('is restricted to Action targets (and returning actions when defaultValue is set) at compile time', () => {
    // @ts-expect-error WithGraphQL is Action-only
    const _badResolver = () => Resolver(WithGraphQL());

    // @ts-expect-error WithGraphQL is Action-only
    const _badEntity = () => Entity(WithGraphQL());

    // @ts-expect-error WithGraphQL({ defaultValue }) requires a returning Action
    const _badVoidDefault = () => Action(WithGraphQL({ defaultValue: null }));

    expect(typeof _badResolver).toBe('function');
    expect(typeof _badEntity).toBe('function');
    expect(typeof _badVoidDefault).toBe('function');
  });
});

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

    expect(getActionMetadata(WrappedAction)).toMatchObject({ graphqlInput: {}, addedTransports: ['graphql'] });
    expect(getActionMetadata(FlatAction)).toMatchObject({ graphqlInput: false, addedTransports: ['graphql'] });
    expect(getActionMetadata(PathParamsSeparateAction)).toMatchObject({
      graphqlInput: { separate: 'pathParams' },
      addedTransports: ['graphql'],
    });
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

    expect(getActionMetadata(QueryAction)).toMatchObject({ operation: 'query', addedTransports: ['graphql'] });
    expect(getActionMetadata(MutationAction)).toMatchObject({ operation: 'mutation', addedTransports: ['graphql'] });

    // @ts-expect-error WithOperation is Action-only
    const _badResolver = () => Resolver(WithOperation('query'));

    // @ts-expect-error WithOperation is Action-only
    const _badEntity = () => Entity(WithOperation('mutation'));

    expect(typeof _badResolver).toBe('function');
    expect(typeof _badEntity).toBe('function');
  });
});

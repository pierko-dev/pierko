import 'reflect-metadata';
import { describe, expect, expectTypeOf, it } from 'vitest';

import { Entity, Property } from '../../entity/index.ts';
import { createPierkoApp } from '../../main.ts';
import { PierkoObject } from '../../object/index.ts';
import { Resolver } from '../../resolver/index.ts';
import { Action } from '../action.ts';
import { getActionMetadata } from '../metadata.ts';

import { WithRoute } from './route.ts';
import { WithDefaultValue, WithDeprecated, WithDescription, WithNullable, WithSchemaName } from './schema.ts';

class SchemaSummary extends PierkoObject {
  @Property(() => String)
  label!: string;
}

describe('Schema metadata action traits (WithNullable, WithDeprecated, WithSchemaName, WithDescription, WithDefaultValue)', () => {
  it('stores schema metadata and widens handle() return type when WithNullable() is applied', async () => {
    class DescribedAction extends Action(
      () => SchemaSummary,
      WithRoute('GET', '/summary'),
      WithNullable(),
      WithSchemaName('customSummary'),
      WithDescription('Returns a nullable summary'),
      WithDeprecated('Use summaryV2 instead'),
      WithDefaultValue(null),
    ) {
      found = false;

      async handle() {
        return this.found ? SchemaSummary.create({ label: 'found' }) : null;
      }
    }

    const result = await new DescribedAction().handle();
    expectTypeOf(result).toEqualTypeOf<SchemaSummary | null>();
    expect(result).toBeNull();

    expect(getActionMetadata(DescribedAction)).toMatchObject({
      nullable: true,
      schemaName: 'customSummary',
      description: 'Returns a nullable summary',
      deprecationReason: 'Use summaryV2 instead',
      defaultValue: null,
      addedTransports: ['rest', 'graphql'],
    });

    class AgnosticAction extends Action(
      () => SchemaSummary,
      WithNullable(),
      WithDescription('Agnostic'),
      WithDeprecated('Old'),
    ) {
      handle() {
        return null;
      }
    }

    expect(getActionMetadata(AgnosticAction).addedTransports).toEqual([]);
  });

  it('exposes WithDescription, WithDeprecated, and WithSchemaName through GraphQL introspection', async () => {
    class StatsAction extends Action(
      () => SchemaSummary,
      WithRoute('GET', '/stats'),
      WithSchemaName('serviceStats'),
      WithDescription('Returns live service stats'),
      WithDeprecated('Scheduled for removal'),
    ) {
      handle() {
        return SchemaSummary.create({ label: 'live' });
      }
    }

    class StatsResolver extends Resolver() {
      getStats = StatsAction;
    }

    const app = await createPierkoApp({
      router: { resolvers: [StatsResolver], rest: false },
    });

    const response = await app.request('/graphql', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        query: `{
          __schema {
            queryType {
              fields(includeDeprecated: true) {
                name
                description
                isDeprecated
                deprecationReason
              }
            }
          }
        }`,
      }),
    });

    const json = (await response.json()) as {
      data: {
        __schema: {
          queryType: {
            fields: Array<{
              name: string;
              description: string | null;
              isDeprecated: boolean;
              deprecationReason: string | null;
            }>;
          };
        };
      };
    };

    const statsField = json.data.__schema.queryType.fields.find((field) => field.name === 'serviceStats');
    expect(statsField).toEqual({
      name: 'serviceStats',
      description: 'Returns live service stats',
      isDeprecated: true,
      deprecationReason: 'Scheduled for removal',
    });
  });

  it('is restricted to Action targets (and returning actions for WithNullable / WithDefaultValue) at compile time', () => {
    // @ts-expect-error WithDescription is Action-only
    const _badResolver = () => Resolver(WithDescription('nope'));

    // @ts-expect-error WithNullable is Action-only
    const _badEntity = () => Entity(WithNullable());

    // @ts-expect-error WithNullable requires a returning Action
    const _badVoidNullable = () => Action(WithNullable());

    // @ts-expect-error WithDefaultValue requires a returning Action
    const _badVoidDefault = () => Action(WithDefaultValue('fallback'));

    expect(typeof _badResolver).toBe('function');
    expect(typeof _badEntity).toBe('function');
    expect(typeof _badVoidNullable).toBe('function');
    expect(typeof _badVoidDefault).toBe('function');
  });
});

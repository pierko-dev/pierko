import 'reflect-metadata';
import { describe, expect, it } from 'vitest';

import { Entity, Property } from '../../entity/index.ts';
import { Resolver } from '../../resolver/index.ts';
import { getResolverTransports, WithTransports } from '../../traits/transports.ts';
import { Action } from '../action.ts';
import { getActionMetadata } from '../metadata.ts';

import { WithMethod, WithOperation, WithPath, WithRoute } from './route.ts';

class RouteItem extends Entity() {
  @Property(() => String)
  name!: string;
}

describe('WithPath, WithMethod, WithRoute, and WithOperation', () => {
  it('configures normalized paths, HTTP methods, and GraphQL operation types on Actions', () => {
    class SubPathAction extends Action(WithPath('items/:id'), WithMethod('PATCH'), WithOperation('mutation')) {
      handle() {
        // noop
      }
    }

    expect(getActionMetadata(SubPathAction)).toMatchObject({
      path: '/items/:id',
      pathParams: ['id'],
      method: 'PATCH',
      operation: 'mutation',
    });

    class RootPathAction extends Action(WithRoute('GET', '   ')) {
      handle() {
        // noop
      }
    }

    expect(getActionMetadata(RootPathAction)).toMatchObject({
      path: '/',
      method: 'GET',
    });
  });

  it('normalizes Resolver base paths via WithPath and composes with other Resolver traits in any order', () => {
    class PathedA extends Resolver.For(RouteItem, WithTransports('rest'), WithPath('api/v1/catalog/')) {}
    class PathedB extends Resolver.For(RouteItem, WithPath('/api/v2/catalog///'), WithTransports('graphql')) {}
    class RootPathed extends Resolver(WithPath('/')) {}
    class EmptyPathed extends Resolver(WithPath('   ')) {}

    expect(PathedA.routePath).toBe('/api/v1/catalog');
    expect(PathedB.routePath).toBe('/api/v2/catalog');
    expect(RootPathed.routePath).toBe('/');
    expect(EmptyPathed.routePath).toBe('/');

    expect(getResolverTransports(PathedA)).toEqual(['rest']);
    expect(getResolverTransports(PathedB)).toEqual(['graphql']);
  });

  it('enforces target typing at compile time', () => {
    // @ts-expect-error WithPath is for Resolvers and Actions, not Entities
    const _badEntityPath = () => Entity(WithPath('/v1'));

    // @ts-expect-error WithMethod is Action-only
    const _badResolverMethod = () => Resolver(WithMethod('GET'));

    // @ts-expect-error WithRoute is Action-only
    const _badResolverRoute = () => Resolver(WithRoute('GET', '/health'));

    // @ts-expect-error WithOperation is Action-only
    const _badResolverOperation = () => Resolver(WithOperation('query'));

    expect(typeof _badEntityPath).toBe('function');
    expect(typeof _badResolverMethod).toBe('function');
    expect(typeof _badResolverRoute).toBe('function');
    expect(typeof _badResolverOperation).toBe('function');
  });
});

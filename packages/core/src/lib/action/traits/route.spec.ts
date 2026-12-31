import 'reflect-metadata';
import { describe, expect, it } from 'vitest';

import { Entity, Property } from '../../entity/index.ts';
import { Resolver } from '../../resolver/index.ts';
import { getResolverAddedTransports, getResolverTransports, WithTransports } from '../../traits/transports.ts';
import { Action } from '../action.ts';
import { getActionMetadata } from '../metadata.ts';

import { extractPathParams, WithMethod, WithPath, WithRoute } from './route.ts';

class RouteItem extends Entity() {
  @Property(() => String)
  name!: string;
}

describe('WithPath, WithMethod, and WithRoute', () => {
  it('configures normalized paths and HTTP methods on Actions', () => {
    class SubPathAction extends Action(WithPath('items/:id'), WithMethod('PATCH')) {
      handle() {
        // noop
      }
    }

    expect(getActionMetadata(SubPathAction)).toMatchObject({
      path: '/items/:id',
      method: 'PATCH',
      addedTransports: ['rest'],
    });
    expect(extractPathParams(getActionMetadata(SubPathAction).path)).toEqual(['id']);

    class RootPathAction extends Action(WithRoute('GET', '   ')) {
      handle() {
        // noop
      }
    }

    expect(getActionMetadata(RootPathAction)).toMatchObject({
      path: '/',
      method: 'GET',
      addedTransports: ['rest'],
    });
  });

  it('normalizes Resolver base paths via WithPath and composes with other Resolver traits in any order', () => {
    class PathedA extends Resolver(() => RouteItem, WithTransports('rest'), WithPath('api/v1/catalog/')) {}
    class PathedB extends Resolver(() => RouteItem, WithPath('/api/v2/catalog///'), WithTransports('graphql')) {}
    class RootPathed extends Resolver(WithPath('/')) {}
    class EmptyPathed extends Resolver(WithPath('   ')) {}

    expect(PathedA.routePath).toBe('/api/v1/catalog');
    expect(PathedB.routePath).toBe('/api/v2/catalog');
    expect(RootPathed.routePath).toBe('/');
    expect(EmptyPathed.routePath).toBe('/');

    expect(getResolverTransports(PathedA)).toEqual(['rest']);
    expect(getResolverTransports(PathedB)).toEqual(['graphql']);
    expect(getResolverAddedTransports(RootPathed)).toEqual(['rest']);
    expect(getResolverAddedTransports(PathedB)).toEqual(['rest']);
  });

  it('enforces target typing at compile time', () => {
    // @ts-expect-error WithPath is for Resolvers and Actions, not Entities
    const _badEntityPath = () => Entity(WithPath('/v1'));

    // @ts-expect-error WithMethod is Action-only
    const _badResolverMethod = () => Resolver(WithMethod('GET'));

    // @ts-expect-error WithRoute is Action-only
    const _badResolverRoute = () => Resolver(WithRoute('GET', '/health'));

    expect(typeof _badEntityPath).toBe('function');
    expect(typeof _badResolverMethod).toBe('function');
    expect(typeof _badResolverRoute).toBe('function');
  });
});

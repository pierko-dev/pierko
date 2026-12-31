import 'reflect-metadata';
import { describe, expect, it } from 'vitest';

import { Entity, Property } from '../entity/index.ts';

import { BaseResolver, isPierkoResolver, Resolver } from './resolver.ts';

class BlogPost extends Entity() {
  @Property(() => String)
  title!: string;
}

describe('Resolver and BaseResolver', () => {
  it('derives entityName, routeSegment, and routePath for standalone and entity-bound resolvers', () => {
    class HealthCheckResolver extends Resolver() {}
    class CustomPostsResolver extends Resolver(() => BlogPost) {}
    const DirectEntityResolver = Resolver(() => BlogPost);

    expect(HealthCheckResolver.entityName).toBe('healthCheck');
    expect(HealthCheckResolver.routeSegment).toBe('health-check');
    expect(HealthCheckResolver.routePath).toBe('/health-check');

    expect(CustomPostsResolver.entityName).toBe('blogPost');
    expect(CustomPostsResolver.routeSegment).toBe('blog-post');
    expect(CustomPostsResolver.routePath).toBe('/blog-post');

    expect(DirectEntityResolver.name).toBe('BlogPostResolver');
    expect(DirectEntityResolver.entityName).toBe('blogPost');

    expect(isPierkoResolver(HealthCheckResolver)).toBe(true);
    expect(isPierkoResolver(CustomPostsResolver)).toBe(true);
    expect(isPierkoResolver(BaseResolver)).toBe(true);
    expect(isPierkoResolver(class NotAResolver {})).toBe(false);
    expect(isPierkoResolver(null)).toBe(false);
  });

  it('supports lazy entity thunks declared after the resolver and rejects non-entity thunks at compile time', () => {
    class LateBoundResolver extends Resolver(() => LateEntity) {}

    class LateEntity extends Entity() {
      @Property(() => String)
      name!: string;
    }

    expect(LateBoundResolver.entityName).toBe('lateEntity');
    expect(LateBoundResolver.routePath).toBe('/late-entity');

    // @ts-expect-error non-Entity class is rejected in Resolver(() => ...)
    const _badResolver = () => Resolver(() => class Plain {});
    // @ts-expect-error direct Entity class without thunk is rejected
    const _badDirectEntity = () => Resolver(BlogPost);

    expect(typeof _badResolver).toBe('function');
    expect(typeof _badDirectEntity).toBe('function');
  });
});

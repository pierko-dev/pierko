import 'reflect-metadata';
import { describe, expect, it } from 'vitest';

import { Entity, Property } from '../entity/index.ts';

import { BaseResolver, isPierkoResolver, Resolver } from './resolver.ts';

class BlogPost extends Entity() {
  @Property(() => String)
  title!: string;
}

describe('Resolver, Resolver.For, and BaseResolver', () => {
  it('derives entityName, routeSegment, and routePath for standalone and entity-bound resolvers', () => {
    class HealthCheckResolver extends Resolver() {}
    class CustomPostsResolver extends Resolver.For(BlogPost) {}

    expect(HealthCheckResolver.entityName).toBe('healthCheck');
    expect(HealthCheckResolver.routeSegment).toBe('health-check');
    expect(HealthCheckResolver.routePath).toBe('/health-check');

    expect(CustomPostsResolver.entityName).toBe('blogPost');
    expect(CustomPostsResolver.routeSegment).toBe('blog-post');
    expect(CustomPostsResolver.routePath).toBe('/blog-post');

    expect(isPierkoResolver(HealthCheckResolver)).toBe(true);
    expect(isPierkoResolver(CustomPostsResolver)).toBe(true);
    expect(isPierkoResolver(BaseResolver)).toBe(true);
    expect(isPierkoResolver(class NotAResolver {})).toBe(false);
    expect(isPierkoResolver(null)).toBe(false);
  });
});

import 'reflect-metadata';
import { describe, expect, it } from 'vitest';

import { Entity, Property } from '../entity/index.ts';

import { ResolverRegistry } from './registry.ts';
import { Resolver } from './resolver.ts';

class RegistryPost extends Entity() {
  @Property(() => String)
  title!: string;
}

describe('ResolverRegistry', () => {
  it('registers, retrieves, checks, replaces, and clears resolvers', () => {
    class AlphaResolver extends Resolver() {}
    class BetaResolver extends Resolver() {}

    const registry = new ResolverRegistry();

    expect(registry.has('alpha')).toBe(false);
    expect(() => registry.get('alpha')).toThrow('No resolver "alpha" registered. Known: (none)');

    registry.register([AlphaResolver, BetaResolver]);

    expect(registry.has('alpha')).toBe(true);
    expect(registry.has('beta')).toBe(true);
    expect(registry.get('alpha')).toBeInstanceOf(AlphaResolver);
    expect(() => registry.get('gamma')).toThrow('No resolver "gamma" registered. Known: alpha, beta');

    // Re-registering replaces the previous map
    registry.register([BetaResolver]);
    expect(registry.has('alpha')).toBe(false);
    expect(registry.has('beta')).toBe(true);

    registry.clear();
    expect(registry.has('beta')).toBe(false);
  });

  it('throws on duplicate resolver entityName registrations', () => {
    class FirstPostResolver extends Resolver(() => RegistryPost) {}
    class SecondPostResolver extends Resolver(() => RegistryPost) {}

    const registry = new ResolverRegistry();

    expect(() => registry.register([FirstPostResolver, SecondPostResolver])).toThrow(
      'Duplicate resolver name "registryPost" (from SecondPostResolver), resolver names must be unique.',
    );
  });
});

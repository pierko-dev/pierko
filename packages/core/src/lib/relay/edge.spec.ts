import 'reflect-metadata';
import { getMetadataStorage, ObjectType } from 'type-graphql';
import { describe, expect, it } from 'vitest';

import { Edge } from './edge.ts';

describe('Relay Edge', () => {
  it('derives the GraphQL ObjectType name from nodeType.name and registers node and cursor fields', () => {
    @ObjectType()
    class EdgeSampleItem {
      id!: string;
    }

    const SampleEdge = Edge(EdgeSampleItem);
    const storage = getMetadataStorage();

    expect(SampleEdge.name).toBe('EdgeSampleItemEdge');
    expect(storage.objectTypes.some((t) => t.target === SampleEdge && t.name === 'EdgeSampleItemEdge')).toBe(true);

    const fieldNames = storage.fields.filter((f) => f.target === SampleEdge).map((f) => f.name);
    expect(fieldNames).toEqual(expect.arrayContaining(['node', 'cursor']));

    const instance = Object.assign(new SampleEdge(), { node: new EdgeSampleItem(), cursor: 'cursor-1' });
    expect(instance).toBeInstanceOf(SampleEdge);
    expect(instance.cursor).toBe('cursor-1');
  });

  it('supports an optional explicit name override without duplicating the Edge suffix', () => {
    @ObjectType()
    class MemberItem {
      id!: string;
    }

    const NamedEdge = Edge(MemberItem, 'FeaturedMember');
    const SuffixedEdge = Edge(MemberItem, 'TeamMemberEdge');
    const storage = getMetadataStorage();

    expect(NamedEdge.name).toBe('FeaturedMemberEdge');
    expect(storage.objectTypes.some((t) => t.target === NamedEdge && t.name === 'FeaturedMemberEdge')).toBe(true);

    expect(SuffixedEdge.name).toBe('TeamMemberEdge');
    expect(storage.objectTypes.some((t) => t.target === SuffixedEdge && t.name === 'TeamMemberEdge')).toBe(true);
  });

  it('throws when given an anonymous class without an explicit name', () => {
    const anonymousClass = (() => class {})();
    Object.defineProperty(anonymousClass, 'name', { value: '' });

    expect(() => Edge(anonymousClass)).toThrow('Edge(...) requires a named node class or an explicit name.');
  });
});

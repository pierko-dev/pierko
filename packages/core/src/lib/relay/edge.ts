import type { ConnectionCursor, Edge as RelayEdge } from 'graphql-relay';
import { type ClassType, Field, ObjectType } from 'type-graphql';

/**
 * Creates a concrete GraphQL Relay Edge `@ObjectType` class for `NodeType`,
 * automatically deriving the schema name `<NodeName>Edge` from `NodeType.name`
 * (or an optional explicit `name`).
 */
export function Edge<NodeType extends object>(NodeType: ClassType<NodeType>, name?: string) {
  const rawName = (name ?? NodeType.name).trim();

  if (!rawName) {
    throw new Error('Edge(...) requires a named node class or an explicit name.');
  }

  const nodeName = rawName.replace(/Edge$/, '') || rawName;
  const edgeName = `${nodeName}Edge`;

  @ObjectType(edgeName)
  class EdgeClass implements RelayEdge<NodeType> {
    @Field(() => NodeType)
    node!: NodeType;

    @Field(() => String, { description: 'Used in `before` and `after` args' })
    cursor!: ConnectionCursor;
  }

  Object.defineProperty(EdgeClass, 'name', { value: edgeName });

  return EdgeClass;
}

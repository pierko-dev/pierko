import { Entity, Property, WithTimestamps, WithVersion } from 'pierko';
import { Float, Int } from 'type-graphql';

import { Address } from '../objects/address.js';

export class User extends Entity(WithTimestamps, WithVersion) {
  @Property(() => String)
  name!: string;

  @Property(() => Int, { defaultValue: 0 })
  age!: number;

  @Property(() => Float, { defaultValue: 5.0 })
  rating!: number;

  @Property(() => Boolean, { defaultValue: true })
  active!: boolean;

  @Property(() => Date)
  joinedAt!: Date;

  @Property(() => [String], { defaultValue: [] })
  tags!: Array<string>;

  @Property(() => String, { nullable: true })
  bio?: string | null;

  @Property(() => Address, { nullable: true })
  address?: Address | null;
}

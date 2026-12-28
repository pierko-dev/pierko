import { Action, Property, WithStatusCode } from 'pierko';
import { Float, Int } from 'type-graphql';

import { User } from '../../../entities/user.js';
import { Address } from '../../../objects/address.js';
import { users } from '../../../store/users.js';

export class CreateUserAction extends Action.Returning(() => User, WithStatusCode(201)) {
  @Property(() => String)
  name!: string;

  @Property(() => Int, { defaultValue: 0 })
  age!: number;

  @Property(() => Float, { defaultValue: 5.0 })
  rating!: number;

  @Property(() => Boolean, { defaultValue: true })
  active!: boolean;

  @Property(() => [String], { defaultValue: [] })
  tags!: Array<string>;

  @Property(() => String, { nullable: true })
  bio?: string | null;

  @Property(() => Address, { nullable: true })
  address?: Address | null;

  handle() {
    const id = crypto.randomUUID();
    const now = new Date();
    const user = Object.assign(new User(), {
      id,
      name: this.name,
      age: this.age,
      rating: this.rating,
      active: this.active,
      joinedAt: now,
      tags: this.tags,
      bio: this.bio ?? null,
      address: this.address ? Address.create(this.address) : null,
      version: 1,
      createdAt: now,
      updatedAt: now,
    });

    users.set(id, user);
    return user;
  }
}

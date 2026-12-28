import { Action, NotFoundError, Property } from 'pierko';
import { Float, Int } from 'type-graphql';

import { User } from '../../../entities/user.js';
import { Address } from '../../../objects/address.js';
import { users } from '../../../store/users.js';

export class UpdateUserAction extends Action.Returning(() => User) {
  @Property(() => String)
  id!: string;

  @Property(() => String, { nullable: true })
  name?: string | null;

  @Property(() => Int, { nullable: true })
  age?: number | null;

  @Property(() => Float, { nullable: true })
  rating?: number | null;

  @Property(() => Boolean, { nullable: true })
  active?: boolean | null;

  @Property(() => [String], { nullable: true })
  tags?: Array<string> | null;

  @Property(() => String, { nullable: true })
  bio?: string | null;

  @Property(() => Address, { nullable: true })
  address?: Address | null;

  handle() {
    const user = users.get(this.id);

    if (!user) {
      throw new NotFoundError(`User "${this.id}" not found`);
    }

    if (this.name !== undefined && this.name !== null) {
      user.name = this.name;
    }

    if (this.age !== undefined && this.age !== null) {
      user.age = this.age;
    }

    if (this.rating !== undefined && this.rating !== null) {
      user.rating = this.rating;
    }

    if (this.active !== undefined && this.active !== null) {
      user.active = this.active;
    }

    if (this.tags !== undefined && this.tags !== null) {
      user.tags = this.tags;
    }

    if (this.bio !== undefined) {
      user.bio = this.bio;
    }

    if (this.address !== undefined) {
      user.address = this.address ? Address.create(this.address) : null;
    }

    user.version += 1;
    user.updatedAt = new Date();
    return user;
  }
}

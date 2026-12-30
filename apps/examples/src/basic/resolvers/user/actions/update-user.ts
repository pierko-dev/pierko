import { Action, NotFoundError, WithFields } from 'pierko';

import { User } from '../../../entities/user.js';
import { Address } from '../../../objects/address.js';
import { users } from '../../../store/users.js';

export class UpdateUserAction extends Action.Returning(() => User, WithFields(User, { omit: ['joinedAt'], partial: true })) {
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

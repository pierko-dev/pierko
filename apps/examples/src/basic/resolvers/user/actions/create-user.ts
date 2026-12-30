import { Action, WithFields, WithStatusCode } from 'pierko';

import { User } from '../../../entities/user.js';
import { Address } from '../../../objects/address.js';
import { users } from '../../../store/users.js';

export class CreateUserAction extends Action.Returning(
  () => User,
  WithFields(User, { omit: ['joinedAt'] }),
  WithStatusCode(201),
) {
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

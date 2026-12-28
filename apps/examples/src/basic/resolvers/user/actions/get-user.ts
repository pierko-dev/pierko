import { Action, NotFoundError, Property } from 'pierko';

import { User } from '../../../entities/user.js';
import { users } from '../../../store/users.js';

export class GetUserAction extends Action.Returning(() => User) {
  @Property(() => String)
  id!: string;

  handle() {
    const user = users.get(this.id);

    if (!user) {
      throw new NotFoundError(`User "${this.id}" not found`);
    }

    return user;
  }
}

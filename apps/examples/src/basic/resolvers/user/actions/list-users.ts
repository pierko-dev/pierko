import { Action, Property } from 'pierko';

import { User } from '../../../entities/user.js';
import { users } from '../../../store/users.js';

export class ListUsersAction extends Action.Returning(() => [User]) {
  @Property(() => String, { nullable: true })
  search?: string | null;

  handle() {
    const all = [...users.values()];

    if (!this.search) {
      return all;
    }

    const query = this.search.toLowerCase();
    return all.filter((user) => user.name.toLowerCase().includes(query));
  }
}

import { Action, NotFoundError, Property } from 'pierko';

import { users } from '../../../store/users.js';

export class DeleteUserAction extends Action() {
  @Property(() => String)
  id!: string;

  handle() {
    if (!users.delete(this.id)) {
      throw new NotFoundError(`User "${this.id}" not found`);
    }
  }
}

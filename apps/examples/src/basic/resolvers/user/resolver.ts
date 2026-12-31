import { Resolver } from 'pierko';

import { User } from '../../entities/user.js';

import {
  CreateUserAction,
  DeleteUserAction,
  GetUserAction,
  ListUsersAction,
  UpdateUserAction,
} from './actions/index.js';

export class UserResolver extends Resolver(() => User) {
  listUsers = ListUsersAction;
  getUser = GetUserAction;
  createUser = CreateUserAction;
  updateUser = UpdateUserAction;
  deleteUser = DeleteUserAction;
}

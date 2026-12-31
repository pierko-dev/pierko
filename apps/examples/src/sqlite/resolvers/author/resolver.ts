import { Resolver } from 'pierko';

import { Author } from '../../entities/author.js';

import { CreateAuthorAction, ListAuthorsAction } from './actions.js';

export class AuthorResolver extends Resolver(() => Author) {
  listAuthors = ListAuthorsAction;
  createAuthor = CreateAuthorAction;
}

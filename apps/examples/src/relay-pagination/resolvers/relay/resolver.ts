import { Resolver } from 'pierko';

import { ActivityEvent, Book, Review } from '../../entities/models.js';

import {
  GetBookByGlobalIdAction,
  GetBookGlobalIdAction,
  ListActivityEventsAction,
  ListBooksAction,
  ListReviewsAction,
} from './actions.js';

export class BookResolver extends Resolver(() => Book) {
  listBooks = ListBooksAction;
  getBookGlobalId = GetBookGlobalIdAction;
  getBookByGlobalId = GetBookByGlobalIdAction;
}

export class ReviewResolver extends Resolver(() => Review) {
  listReviews = ListReviewsAction;
}

export class ActivityEventResolver extends Resolver(() => ActivityEvent) {
  listActivityEvents = ListActivityEventsAction;
}

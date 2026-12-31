import { Resolver } from 'pierko';

import { Event } from '../../entities/event.js';

import { CreateEventAction, DeleteEventAction, GetEventAction, ListEventsAction } from './actions.js';

export class EventResolver extends Resolver(() => Event) {
  listEvents = ListEventsAction;
  getEvent = GetEventAction;
  createEvent = CreateEventAction;
  deleteEvent = DeleteEventAction;
}

import { Action, NotFoundError, Property, WithStatusCode } from 'pierko';

import { Event } from '../../entities/event.js';
import { EventMetadata } from '../../objects/event-metadata.js';

export class ListEventsAction extends Action.Returning(() => [Event]) {
  handle() {
    return Event.find({ order: { startsAt: 'ASC' } });
  }
}

export class GetEventAction extends Action.Returning(() => Event) {
  @Property(() => String)
  id!: string;

  async handle() {
    const event = await Event.findOneBy({ id: this.id });

    if (!event) {
      throw new NotFoundError(`Event "${this.id}" not found`);
    }

    return event;
  }
}

export class CreateEventAction extends Action.Returning(() => Event, WithStatusCode(201)) {
  @Property(() => String)
  title!: string;

  @Property(() => Date)
  startsAt!: Date;

  @Property(() => [String], { defaultValue: [] })
  tags!: Array<string>;

  @Property(() => EventMetadata, { nullable: true })
  metadata?: EventMetadata | null;

  handle() {
    const event = Event.create({
      title: this.title,
      startsAt: this.startsAt,
      tags: this.tags,
      metadata: this.metadata ? EventMetadata.create(this.metadata) : null,
    });

    return event.save();
  }
}

export class DeleteEventAction extends Action() {
  @Property(() => String)
  id!: string;

  async handle() {
    const event = await Event.findOneBy({ id: this.id });

    if (!event) {
      throw new NotFoundError(`Event "${this.id}" not found`);
    }

    await event.remove();
  }
}

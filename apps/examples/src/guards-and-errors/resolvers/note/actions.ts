import {
  Action,
  BadRequestError,
  ConflictError,
  NotFoundError,
  Property,
  UnprocessableEntityError,
  WithGuards,
  WithMethod,
  WithPath,
  WithStatusCode,
} from 'pierko';

import { requireRole } from '../../guards.js';
import { SecretNote } from '../../objects/secret-note.js';
import { notes } from '../../store/notes.js';

export class ListNotesAction extends Action.Returning(() => [SecretNote]) {
  handle() {
    return [...notes.values()];
  }
}

export class GetNoteAction extends Action.Returning(() => SecretNote) {
  @Property(() => String)
  id!: string;

  handle() {
    const note = notes.get(this.id);

    if (!note) {
      throw new NotFoundError(`Note "${this.id}" was not found`, { details: { id: this.id } });
    }

    return note;
  }
}

export class CreateNoteAction extends Action.Returning(
  () => SecretNote,
  WithStatusCode(201),
  WithGuards(requireRole('editor')),
) {
  @Property(() => String)
  title!: string;

  @Property(() => String)
  content!: string;

  handle() {
    const trimmed = this.title.trim();

    if (!trimmed) {
      throw new BadRequestError('Note title must not be empty');
    }

    if (trimmed.toLowerCase() === 'classified') {
      throw new UnprocessableEntityError('Title "classified" is reserved', {
        details: { field: 'title' },
      });
    }

    const duplicate = [...notes.values()].some((note) => note.title.toLowerCase() === trimmed.toLowerCase());

    if (duplicate) {
      throw new ConflictError(`A note titled "${trimmed}" already exists`, {
        details: { title: trimmed },
      });
    }

    const id = `note-${notes.size + 1}`;
    const note = SecretNote.create({ id, title: trimmed, content: this.content });

    notes.set(id, note);
    return note;
  }
}

export class DeleteNoteAction extends Action(WithGuards(requireRole('admin'))) {
  @Property(() => String)
  id!: string;

  handle() {
    if (!notes.delete(this.id)) {
      throw new NotFoundError(`Note "${this.id}" was not found`);
    }
  }
}

/**
 * Throws an unexpected non-HttpError to demonstrate:
 * - Custom `router.rest.onError` formatting 500 responses safely
 * - GraphQL `maskedErrors: true` hiding internal error details from clients
 */
export class TriggerCrashAction extends Action.Returning(() => SecretNote, WithMethod('GET'), WithPath('/crash')) {
  handle(): SecretNote {
    throw new Error('Internal connection string: postgres://secret@db.internal');
  }
}

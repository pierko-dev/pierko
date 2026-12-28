import { Resolver, WithGuards, WithPath } from 'pierko';

import { requireAuthenticated } from '../../guards.js';

import { CreateNoteAction, DeleteNoteAction, GetNoteAction, ListNotesAction, TriggerCrashAction } from './actions.js';

export class NoteResolver extends Resolver(WithPath('/notes'), WithGuards(requireAuthenticated)) {
  listNotes = ListNotesAction;
  triggerCrash = TriggerCrashAction;
  getNote = GetNoteAction;
  createNote = CreateNoteAction;
  deleteNote = DeleteNoteAction;
}

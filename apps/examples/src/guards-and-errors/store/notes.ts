import { SecretNote } from '../objects/secret-note.js';

export const notes = new Map<string, SecretNote>([
  [
    'note-1',
    SecretNote.create({
      id: 'note-1',
      title: 'Release Checklist',
      content: 'Verify build, typecheck, lint, and tests before publishing.',
    }),
  ],
]);

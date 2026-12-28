import { Action, Property, WithStatusCode } from 'pierko';

import { Author } from '../../entities/author.js';
import { Profile } from '../../entities/profile.js';

export class ListAuthorsAction extends Action.Returning(() => [Author]) {
  handle() {
    return Author.find({
      relations: { profile: true, posts: true },
      order: { createdAt: 'ASC' },
    });
  }
}

export class CreateAuthorAction extends Action.Returning(() => Author, WithStatusCode(201)) {
  @Property(() => String)
  name!: string;

  @Property(() => String)
  email!: string;

  @Property(() => String, { nullable: true })
  bio?: string | null;

  @Property(() => String, { nullable: true })
  website?: string | null;

  handle() {
    const profile = this.bio ? Profile.create({ bio: this.bio, website: this.website ?? null }) : null;
    const author = Author.create({ name: this.name, email: this.email, profile });

    return author.save();
  }
}

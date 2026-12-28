import { Entity, Property, WithTimestamps } from 'pierko';

import { Post } from './post.js';
import { Profile } from './profile.js';

export class Author extends Entity(WithTimestamps) {
  @Property(() => String)
  name!: string;

  @Property(() => String, { column: { unique: true } })
  email!: string;

  /** 1:1 relation (owning side with @JoinColumn) */
  @Property(() => Profile, {
    nullable: true,
    relation: { main: true, options: { cascade: true, eager: true } },
  })
  profile?: Profile | null;

  /** 1:N relation */
  @Property(() => [Post], {
    relation: { type: 'one-to-many', inverseSide: (post: Post) => post.author },
  })
  posts!: Array<Post>;
}

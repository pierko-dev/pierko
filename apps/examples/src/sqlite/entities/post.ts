import { Entity, Property, WithSoftDelete, WithTimestamps } from 'pierko';

import { Author } from './author.js';
import { Tag } from './tag.js';

export class Post extends Entity(WithTimestamps, WithSoftDelete) {
  @Property(() => String)
  title!: string;

  @Property(() => String)
  body!: string;

  @Property(() => Boolean, { defaultValue: true })
  published!: boolean;

  /** N:1 relation */
  @Property(() => Author, {
    relation: { type: 'many-to-one', inverseSide: (author: Author) => author.posts, options: { eager: true } },
  })
  author!: Author;

  /** M:N relation (owning side with @JoinTable) */
  @Property(() => [Tag], {
    relation: { main: true, options: { eager: true } },
  })
  tags!: Array<Tag>;
}

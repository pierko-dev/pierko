import { Action, NotFoundError, Property, WithMethod, WithPath, WithStatusCode } from 'pierko';
import { In, IsNull, Not } from 'typeorm';

import { Author } from '../../entities/author.js';
import { Post } from '../../entities/post.js';
import { Tag } from '../../entities/tag.js';

export class ListPostsAction extends Action.Returning(() => [Post]) {
  @Property(() => Boolean, { defaultValue: false })
  includeDeleted!: boolean;

  handle() {
    return Post.find({
      withDeleted: this.includeDeleted,
      order: { createdAt: 'ASC' },
    });
  }
}

export class ListDeletedPostsAction extends Action.Returning(() => [Post], WithPath('/deleted')) {
  handle() {
    return Post.find({
      withDeleted: true,
      where: { deletedAt: Not(IsNull()) },
      order: { deletedAt: 'DESC' },
    });
  }
}

export class GetPostAction extends Action.Returning(() => Post) {
  @Property(() => String)
  id!: string;

  async handle() {
    const post = await Post.findOneBy({ id: this.id });

    if (!post) {
      throw new NotFoundError(`Post "${this.id}" not found`);
    }

    return post;
  }
}

export class CreatePostAction extends Action.Returning(() => Post, WithStatusCode(201)) {
  @Property(() => String)
  title!: string;

  @Property(() => String)
  body!: string;

  @Property(() => String)
  authorId!: string;

  @Property(() => [String], { defaultValue: [] })
  tagSlugs!: Array<string>;

  async handle() {
    const author = await Author.findOneBy({ id: this.authorId });

    if (!author) {
      throw new NotFoundError(`Author "${this.authorId}" not found`);
    }

    const tags = this.tagSlugs.length > 0 ? await Tag.findBy({ slug: In(this.tagSlugs) }) : [];
    const post = Post.create({ title: this.title, body: this.body, published: true, author, tags });

    return post.save();
  }
}

/**
 * Soft-deletes the post via `WithSoftDelete`'s `post.delete()` (sets `deletedAt`).
 */
export class DeletePostAction extends Action() {
  @Property(() => String)
  id!: string;

  async handle() {
    const post = await Post.findOneBy({ id: this.id });

    if (!post) {
      throw new NotFoundError(`Post "${this.id}" not found`);
    }

    await post.delete();
  }
}

/**
 * Restores a previously soft-deleted post.
 */
export class RestorePostAction extends Action.Returning(() => Post, WithMethod('POST'), WithPath('/:id/restore')) {
  @Property(() => String)
  id!: string;

  async handle() {
    const post = await Post.findOne({ where: { id: this.id }, withDeleted: true });

    if (!post) {
      throw new NotFoundError(`Post "${this.id}" not found`);
    }

    return post.recover();
  }
}

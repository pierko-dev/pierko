import { Resolver } from 'pierko';

import { Post } from '../../entities/post.js';

import {
  CreatePostAction,
  DeletePostAction,
  GetPostAction,
  ListDeletedPostsAction,
  ListPostsAction,
  RestorePostAction,
} from './actions.js';

export class PostResolver extends Resolver(() => Post) {
  listPosts = ListPostsAction;
  listDeletedPosts = ListDeletedPostsAction;
  getPost = GetPostAction;
  createPost = CreatePostAction;
  deletePost = DeletePostAction;
  restorePost = RestorePostAction;
}

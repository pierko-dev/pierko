import 'reflect-metadata';
import { describe, expect, it } from 'vitest';

import {
  Action,
  WithBody,
  WithFullBody,
  WithHeaders,
  WithMethod,
  WithOperation,
  WithPath,
  WithPathParams,
  WithQuery,
  WithRoute,
} from '../action/index.ts';
import { Entity, Property } from '../entity/index.ts';
import { PierkoObject } from '../object/index.ts';

import { discoverResolverActions } from './discover-actions.ts';
import { Resolver } from './resolver.ts';

class BlogPost extends Entity() {
  @Property(() => String)
  title!: string;
}

class PayloadDto extends PierkoObject {
  @Property(() => String)
  raw!: string;
}

describe('discoverResolverActions', () => {
  it('infers HTTP methods, GraphQL operations, paths, and REST bindings from conventions and traits', () => {
    class ListPostsAction extends Action.Returning(() => [BlogPost]) {
      @Property(() => String, { nullable: true })
      search?: string | null;

      handle() {
        return [];
      }
    }

    class PluralPostsAction extends Action.Returning(() => [BlogPost]) {
      handle() {
        return [];
      }
    }

    class FindPostAction extends Action.Returning(() => BlogPost) {
      @Property(() => String)
      id!: string;

      handle() {
        return new BlogPost();
      }
    }

    class SearchWithBodyAction extends Action.Returning(() => [BlogPost], WithOperation('query'), WithBody('term')) {
      @Property(() => String)
      term!: string;

      handle() {
        return [];
      }
    }

    class PublishAction extends Action(WithOperation('mutation')) {
      handle() {
        // noop
      }
    }

    class CreatePostAction extends Action.Returning(
      () => BlogPost,
      WithPath('/:orgId'),
      WithPathParams({ organizationId: 'orgId' }),
      WithHeaders('traceId'),
      WithHeaders({ requestId: 'X-Request-Id' }),
      WithQuery('dryRun'),
      WithBody({ title: 'postTitle' }),
    ) {
      @Property(() => String)
      organizationId!: string;

      @Property(() => String)
      traceId!: string;

      @Property(() => String)
      requestId!: string;

      @Property(() => Boolean, { defaultValue: false })
      dryRun!: boolean;

      @Property(() => String)
      title!: string;

      @Property(() => String)
      summary!: string;

      handle() {
        return new BlogPost();
      }
    }

    class EditPostAction extends Action.Returning(() => BlogPost) {
      @Property(() => String)
      id!: string;

      @Property(() => String)
      title!: string;

      handle() {
        return new BlogPost();
      }
    }

    class RemovePostAction extends Action() {
      @Property(() => String)
      id!: string;

      @Property(() => Boolean, { defaultValue: false })
      hard!: boolean;

      handle() {
        // noop
      }
    }

    class QueryIdPostAction extends Action.Returning(() => BlogPost, WithQuery('id')) {
      @Property(() => String)
      id!: string;

      handle() {
        return new BlogPost();
      }
    }

    class IngestPayloadAction extends Action(WithRoute('PUT', '/ingest'), WithFullBody('payload'), WithQuery('source')) {
      @Property(() => PayloadDto)
      payload!: PayloadDto;

      @Property(() => String)
      source!: string;

      handle() {
        // noop
      }
    }

    class BlogPostResolver extends Resolver.For(BlogPost) {
      helper = () => 'ignored';
      constant = 42;

      listPosts = ListPostsAction;
      blogPosts = PluralPostsAction;
      findPost = FindPostAction;
      customSearch = SearchWithBodyAction;
      publish = PublishAction;
      createPost = CreatePostAction;
      editPost = EditPostAction;
      removePost = RemovePostAction;
      getByQueryId = QueryIdPostAction;
      ingest = IngestPayloadAction;
    }

    const actions = discoverResolverActions(BlogPostResolver, new BlogPostResolver());
    const byName = new Map(actions.map((action) => [action.name, action]));

    expect(actions).toHaveLength(10);

    expect(byName.get('listPosts')).toMatchObject({ method: 'GET', operation: 'query', path: '/' });
    expect(byName.get('blogPosts')).toMatchObject({ method: 'GET', operation: 'query', path: '/' });
    expect(byName.get('findPost')).toMatchObject({ method: 'GET', operation: 'query', path: '/:id' });
    expect(byName.get('customSearch')).toMatchObject({ method: 'QUERY', operation: 'query', path: '/' });
    expect(byName.get('publish')).toMatchObject({ method: 'POST', operation: 'mutation', path: '/' });
    expect(byName.get('editPost')).toMatchObject({ method: 'PATCH', operation: 'mutation', path: '/:id' });
    expect(byName.get('removePost')).toMatchObject({ method: 'DELETE', operation: 'mutation', path: '/:id' });
    expect(byName.get('getByQueryId')).toMatchObject({ method: 'GET', operation: 'query', path: '/' });
    expect(byName.get('ingest')).toMatchObject({ method: 'PUT', operation: 'mutation', path: '/ingest' });

    expect(byName.get('createPost')?.restBindings.map(({ field, source, wireName }) => ({ field, source, wireName }))).toEqual([
      { field: 'organizationId', source: 'pathParam', wireName: 'orgId' },
      { field: 'traceId', source: 'header', wireName: 'trace-id' },
      { field: 'requestId', source: 'header', wireName: 'X-Request-Id' },
      { field: 'dryRun', source: 'query', wireName: 'dryRun' },
      { field: 'title', source: 'body', wireName: 'postTitle' },
      { field: 'summary', source: 'body', wireName: 'summary' },
    ]);

    expect(byName.get('removePost')?.restBindings.map(({ field, source, wireName }) => ({ field, source, wireName }))).toEqual([
      { field: 'id', source: 'pathParam', wireName: 'id' },
      { field: 'hard', source: 'query', wireName: 'hard' },
    ]);

    expect(byName.get('ingest')?.restBindings.map(({ field, source, wireName }) => ({ field, source, wireName }))).toEqual([
      { field: 'payload', source: 'fullBody', wireName: 'payload' },
      { field: 'source', source: 'query', wireName: 'source' },
    ]);
  });

  it('throws when HTTP method cannot be inferred from action name or traits', () => {
    class AmbiguousAction extends Action() {
      handle() {
        // noop
      }
    }

    class AmbiguousResolver extends Resolver() {
      doSomething = AmbiguousAction;
    }

    expect(() => discoverResolverActions(AmbiguousResolver, new AmbiguousResolver())).toThrow(
      'Could not infer HTTP method for AmbiguousResolver.doSomething; specify WithMethod(...) or WithRoute(...).',
    );
  });

  it('throws when WithFullBody is combined with another unbound body field', () => {
    class ConflictingBodyAction extends Action(WithMethod('POST'), WithFullBody('payload')) {
      @Property(() => PayloadDto)
      payload!: PayloadDto;

      @Property(() => String)
      extra!: string;

      handle() {
        // noop
      }
    }

    class ConflictResolver extends Resolver() {
      submit = ConflictingBodyAction;
    }

    expect(() => discoverResolverActions(ConflictResolver, new ConflictResolver())).toThrow(
      'Action "ConflictResolver.submit" binds "payload" as full-body, so unbound field "extra" cannot also default to the JSON body.',
    );
  });
});

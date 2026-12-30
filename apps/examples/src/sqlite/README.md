# SQLite Example (Relations, Soft Delete & `additionalSources`)

Runnable out of the box using pre-seeded SQLite databases (`data/app.sqlite` and `data/analytics.sqlite`, copied into `dist/` as build assets).

## What This Showcases

- **TypeORM Relations via `@Property(..., { relation })`**:
  - **1:1**: `Author.profile` -> `Profile` (`main: true` + `cascade: true`)
  - **1:N / N:1**: `Author.posts` <-> `Post.author`
  - **M:N**: `Post.tags` <-> `Tag` (`main: true` join table)
- **`WithSoftDelete`**: `Post` supports soft deletion (`DELETE /post/:id`), listing deleted rows (`GET /post/deleted` or `GET /post?includeDeleted=true`), and restoring (`POST /post/:id/restore`).
- **`additionalSources`**: `entities/analytics/page-view.ts` is automatically routed to the separate `analytics` SQLite database (`data/analytics.sqlite`).

## Run

```bash
yarn nx serve examples -c sqlite
```

To reset and regenerate the pre-seeded `.sqlite` files under `apps/examples/src/sqlite/data/`:

```bash
yarn nx seed-sqlite examples
```

## Try It Out

### `curl`

```bash
# List authors with 1:1 profile and 1:N posts
curl http://localhost:3000/author

# List active posts with N:1 author and M:N tags
curl http://localhost:3000/post

# List soft-deleted posts (includes the seeded soft-deleted draft)
curl http://localhost:3000/post/deleted

# Soft-delete a post, then restore it
curl -i -X DELETE http://localhost:3000/post/<POST_ID>
curl -X POST http://localhost:3000/post/<POST_ID>/restore

# Query the separate `analytics` SQLite database
curl http://localhost:3000/analytics/page-views

# Record a new page view into `analytics.sqlite`
curl -X POST http://localhost:3000/analytics/page-views \
  -H 'content-type: application/json' \
  -d '{"postId":"<POST_ID>","path":"/post/<POST_ID>","referrer":"https://pierko.dev"}'

# GraphQL query across both databases
curl -X POST http://localhost:3000/graphql \
  -H 'content-type: application/json' \
  -d '{"query":"{ listPosts { id title author { name profile { bio } } tags { slug label } } listPageViews { id postId path referrer } }"}'
```

### JetBrains HTTP Client

```http
### List posts with relations
GET http://localhost:3000/post

### List soft-deleted posts
GET http://localhost:3000/post/deleted

### List analytics page views (additionalSources)
GET http://localhost:3000/analytics/page-views

### GraphQL
GRAPHQL http://localhost:3000/graphql

query {
  listAuthors {
    id
    name
    profile { bio website }
    posts { id title }
  }
  listPageViews {
    id
    postId
    path
    referrer
  }
}
```

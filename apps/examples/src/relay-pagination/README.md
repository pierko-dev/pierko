# Relay Pagination & Global IDs

Demonstrates Pierko's Relay Cursor Connections support over both REST and GraphQL, including auto-generated `Entity.Connection`, `ConnectionArgs`, `connectionFromArray`, `connectionFromTuple`, lazy `totalCount` thunks, `WithTotalCount('nullable' | false)`, and `toGlobalId` / `fromGlobalId`.

## What This Showcases

- **`Book.Connection` (default `totalCount: true`)**: required `Int!` powered by a lazy `() => Book.count()` thunk. In GraphQL, `Book.count()` is skipped unless `totalCount` is selected!
- **`Review.Connection` (`WithTotalCount('nullable')`)**: nullable `Int` that returns `null` when `?includeTotal=false` is passed.
- **`ActivityEvent.Connection` (`WithTotalCount(false)`)**: omits `totalCount` completely from the GraphQL schema and REST JSON output (built with `connectionFromArray`).
- **Global IDs**: `toGlobalId('Book', id)` and `fromGlobalId(globalId)` with type validation.

## Run

```bash
yarn nx relay-pagination examples
```

## Try It Out

### `curl`

```bash
# First page of 2 books (REST resolves the lazy totalCount thunk automatically)
curl "http://localhost:3000/book?first=2"

# Next page using the endCursor from pageInfo
curl "http://localhost:3000/book?first=2&after=<END_CURSOR>"

# Encode a book ID into a Relay Global ID, then look it up by Global ID
curl "http://localhost:3000/book/<BOOK_ID>/global-id"
curl "http://localhost:3000/book/node/<GLOBAL_ID>"

# Nullable totalCount (omit count query with includeTotal=false)
curl "http://localhost:3000/review?first=2&includeTotal=false"
curl "http://localhost:3000/review?first=2&includeTotal=true"

# Stream connection with totalCount disabled completely
curl "http://localhost:3000/activity-event?first=2"

# GraphQL: omit `totalCount` and watch the server logs — Book.count() is NOT called!
curl -X POST http://localhost:3000/graphql \
  -H 'content-type: application/json' \
  -d '{"query":"{ listBooks(first: 2) { pageInfo { hasNextPage endCursor } edges { cursor node { id title year } } } }"}'

# GraphQL: now select `totalCount` — Book.count() runs lazily
curl -X POST http://localhost:3000/graphql \
  -H 'content-type: application/json' \
  -d '{"query":"{ listBooks(first: 2) { totalCount edges { node { title } } } listReviews(includeTotal: false) { totalCount edges { node { bookTitle rating } } } listActivityEvents(first: 2) { edges { node { kind summary } } } }"}'
```

### JetBrains HTTP Client

```http
### Paginate books
GET http://localhost:3000/book?first=2

### Reviews with nullable totalCount
GET http://localhost:3000/review?first=2&includeTotal=false

### Activity stream without totalCount
GET http://localhost:3000/activity-event?first=2

### GraphQL Relay connection query
GRAPHQL http://localhost:3000/graphql

query {
  listBooks(first: 2) {
    totalCount
    pageInfo { hasNextPage endCursor }
    edges {
      cursor
      node { id title author year }
    }
  }
}
```

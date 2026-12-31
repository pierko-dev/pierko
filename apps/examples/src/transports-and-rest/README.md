# Transports, REST Bindings & GraphQL Schema Traits

Showcases fine-grained transport selection, explicit REST parameter bindings, response headers & caching, static and runtime HTTP status codes, GraphQL schema metadata traits, and `DisabledAction`.

## What This Showcases

- **`WithTransports`**: dual REST + GraphQL (default), GraphQL-only (`LegacyListAction`), and REST-only (`PublishWebhookAction`).
- **REST route & parameter bindings**: `WithPath`, `WithRoute`, `WithREST`, `WithFullBody`, and `PierkoInput.from(...)`.
- **Response metadata**: `WithResponseHeaders` (Resolver + Action level), `WithCacheControl`, `WithStatusCode(202)`, and runtime `this.setStatusCode(201 | 200)`.
- **GraphQL traits & input wrapping**: `WithGraphQL` (`operation`, `name`, `input: false`, `input: { separate: 'pathParams' }`, and custom `{ name, argName, nullable }`), `WithDescription`, `WithDeprecated`, and `WithNullable`.
- **`DisabledAction`**: excludes an action from every transport and emits a startup warning.

## Run

```bash
yarn nx serve examples -c transports-and-rest
```

## Endpoints

| Action               | Transports     | REST                                                     | GraphQL                                                                       |
| -------------------- | -------------- | -------------------------------------------------------- | ----------------------------------------------------------------------------- |
| `listArticles`       | REST + GraphQL | `GET /articles?published=true`                           | `Query.listArticles(published)`                                               |
| `searchArticles`     | REST + GraphQL | `GET /articles/search?query=pierko&published=true`       | `Query.searchArticles(filter: ArticleSearchInput)` (wrapped query input)      |
| `getArticleBySlug`   | REST + GraphQL | `GET /articles/by-slug/:articleSlug`                     | `Query.getArticleBySlug(slug)` (nullable)                                     |
| `legacyList`         | GraphQL only   | -                                                        | `Query.allArticlesLegacy` (deprecated)                                        |
| `publishWebhook`     | REST only      | `POST /articles/:articleId/webhook?dryRun=false` (`202`) | -                                                                             |
| `upsertArticle`      | REST + GraphQL | `PUT /articles/:id` (`201` new / `200` existing)         | `Mutation.upsertArticle(id, input: UpsertArticleInput!)` (lifted path param)  |
| `renameArticle`      | REST + GraphQL | `PATCH /articles/:id/rename`                             | `Mutation.renameArticle(id, title)` (flat mutation args via `input: false`)   |
| `experimentalExport` | Disabled       | -                                                        | -                                                                             |

## Try It Out

### `curl`

```bash
# List published articles
curl -i "http://localhost:3000/articles?published=true"

# Fetch by slug (returns Cache-Control + custom headers; returns null for unknown slug)
curl -i http://localhost:3000/articles/by-slug/hello-pierko
curl -i http://localhost:3000/articles/by-slug/does-not-exist

# Trigger REST-only webhook (path param + query + headers + body -> 202 Accepted)
curl -i -X POST "http://localhost:3000/articles/art-2/webhook?dryRun=false" \
  -H 'content-type: application/json' \
  -H 'x-webhook-event: publish' \
  -H 'idempotency-key: req-001' \
  -d '{"note":"Publishing from CI"}'

# Upsert with WithFullBody (201 on first call, 200 on second call)
curl -i -X PUT http://localhost:3000/articles/art-3 \
  -H 'content-type: application/json' \
  -d '{"slug":"new-post","title":"New Post","body":"Written via WithFullBody","published":true}'

# GraphQL: query nullable field + wrapped query input + deprecated renamed field
curl -X POST http://localhost:3000/graphql \
  -H 'content-type: application/json' \
  -d '{"query":"{ getArticleBySlug(slug: \"missing\") { id } searchArticles(filter: { query: \"pierko\", published: true }) { id title } allArticlesLegacy { id title published } }"}'

# GraphQL: flat mutation (`input: false`) vs. lifted path param (`separate: 'pathParams'`)
curl -X POST http://localhost:3000/graphql \
  -H 'content-type: application/json' \
  -d '{"query":"mutation { renameArticle(id: \"art-1\", title: \"Hello Pierko v2\") { id title } }"}'
```

### JetBrains HTTP Client

```http
### Get article by slug (inspect Cache-Control and x-* headers)
GET http://localhost:3000/articles/by-slug/hello-pierko

### REST-only webhook (202 Accepted)
POST http://localhost:3000/articles/art-2/webhook?dryRun=true
Content-Type: application/json
x-webhook-event: publish
idempotency-key: req-001

{
  "note": "Dry run test"
}

### Upsert article (201 first time, 200 on repeat)
PUT http://localhost:3000/articles/art-3
Content-Type: application/json

{
  "slug": "new-post",
  "title": "New Post",
  "body": "Written via WithFullBody",
  "published": true
}

### GraphQL
GRAPHQL http://localhost:3000/graphql

query {
  listArticles { id slug title published }
  allArticlesLegacy { id title }
}
```

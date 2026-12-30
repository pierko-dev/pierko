# Pierko Examples

Standalone, runnable Pierko applications demonstrating every core feature of the framework — from zero-config discovery to Relay pagination and multi-database setups.

## Examples Index

| #   | Example                                                      | Command                                                           | External DB?                      | Key Features Showcased                                                                                                                                                                                                                                                                                                             |
| --- | ------------------------------------------------------------ | ----------------------------------------------------------------- | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | [`basic`](./src/basic/README.md)                             | `yarn nx serve examples` _(or `yarn nx serve examples -c basic`)_ | None (in-memory)                  | Zero-config `await pierko()`, flat & `actions/` resolver layouts, all `@Property` types (`String`, `Int`, `Float`, `Boolean`, `Date`, arrays, nullable, defaults, nested `PierkoObject`), `WithTimestamps`, `WithVersion`                                                                                                          |
| 2   | [`explicit-imports`](./src/explicit-imports/README.md)       | `yarn nx serve examples -c explicit-imports`                      | None (in-memory SQLite)           | Explicit `db.entities` & `router.resolvers` arrays, `defaults.conventions` (`mutationMethods`, `queryKeywords`, `queryParamMethods`, `inferIdPath`), `router.rest.basePath`                                                                                                                                                        |
| 3   | [`transports-and-rest`](./src/transports-and-rest/README.md) | `yarn nx serve examples -c transports-and-rest`                   | None (in-memory)                  | `WithTransports` (REST-only, GraphQL-only, dual), `WithPath`, `WithRoute`, `WithPathParams`, `WithQuery`, `WithHeaders`, `WithBody`, `WithFullBody`, `WithResponseHeaders`, `WithCacheControl`, `WithStatusCode`, runtime `setStatusCode`, `WithDescription`, `WithDeprecated`, `WithSchemaName`, `WithNullable`, `DisabledAction` |
| 4   | [`guards-and-errors`](./src/guards-and-errors/README.md)     | `yarn nx serve examples -c guards-and-errors`                     | None (in-memory)                  | Global -> Resolver -> Action `WithGuards` chain, `HttpError` subclasses, custom `router.rest.onError`, GraphQL `maskedErrors`                                                                                                                                                                                                      |
| 5   | [`relay-pagination`](./src/relay-pagination/README.md)       | `yarn nx serve examples -c relay-pagination`                      | None (in-memory SQLite)           | `Entity.Connection`, `ConnectionArgs`, `connectionFromArray`, `connectionFromTuple`, `toGlobalId` / `fromGlobalId`, lazy `totalCount` thunks, `WithTotalCount('nullable' \| false)`                                                                                                                                                |
| 6   | [`sqlite`](./src/sqlite/README.md)                           | `yarn nx serve examples -c sqlite`                                | None (pre-seeded `.sqlite` files) | TypeORM 1:1, 1:N, and M:N relations, `WithSoftDelete`, `additionalSources` (`app.sqlite` + `analytics.sqlite`), `yarn nx seed-sqlite examples`                                                                                                                                                                                     |
| 7   | [`postgres`](./src/postgres/README.md)                       | `yarn nx serve examples -c postgres`                              | Docker (`postgres`)               | PostgreSQL (`pg`): native `timestamptz`, `jsonb`, native PG arrays, relations, `defaultColumnTypes`                                                                                                                                                                                                                                |
| 8   | [`mysql`](./src/mysql/README.md)                             | `yarn nx serve examples -c mysql`                                 | Docker (`mysql`)                  | MySQL (`mysql2`): `datetime`, native `json`, `defaultColumnTypes` overrides                                                                                                                                                                                                                                                        |

## Running the Database Examples

Examples 1–6 run out of the box with zero external setup. For `postgres` and `mysql`, start the services with Docker Compose:

```bash
# Start Postgres and/or MySQL
docker compose -f apps/examples/docker-compose.yml up -d

# Run an example
yarn nx serve examples -c postgres
yarn nx serve examples -c mysql
```

All examples default to port `3000` (override with `PORT=...`). Each example folder includes its own `README.md` with `curl`, GraphQL, and JetBrains HTTP Client snippets.

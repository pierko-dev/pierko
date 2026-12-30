# Explicit Imports & Custom Conventions

Demonstrates opting out of folder scanning by passing explicit `db.entities` and `router.resolvers` arrays, customizing REST/GraphQL naming conventions via `defaults.conventions`, and mounting REST routes under a global `router.rest.basePath`.

## What This Showcases

- **No folder scanning**: `db.entities: [Task]` and `router.resolvers: [TaskResolver]` (backed by in-memory SQLite so it runs out of the box).
- **REST base path**: `router.rest.basePath: '/api/v1'` prefixes every REST route.
- **Custom `defaults.conventions`**:
  - `mutationMethods: { add: 'POST', replace: 'PUT', archive: 'POST', update: false }`
  - `queryKeywords: ['fetch', 'search']`
  - `queryParamMethods: ['GET']`
  - `inferIdPath: false` (disables automatic `/:id` inference so path params are always opt-in via `WithPath`)

## Run

```bash
yarn nx serve examples -c explicit-imports
```

## Endpoints

| Action        | REST                                    | GraphQL                                                            |
| ------------- | --------------------------------------- | ------------------------------------------------------------------ |
| `fetchTasks`  | `GET /api/v1/task?includeArchived=true` | `Query.fetchTasks`                                                 |
| `searchTasks` | `GET /api/v1/task/search?q=...`         | `Query.searchTasks(q: String!)`                                    |
| `fetchTask`   | `GET /api/v1/task/by-id?id=...`         | `Query.fetchTask(id: String!)`                                     |
| `addTask`     | `POST /api/v1/task` (`201`)             | `Mutation.addTask(title: String!)`                                 |
| `replaceTask` | `PUT /api/v1/task/:id`                  | `Mutation.replaceTask(id: String!, title: String!, done: Boolean)` |
| `archiveTask` | `POST /api/v1/task/:id/archive`         | `Mutation.archiveTask(id: String!)`                                |

## Try It Out

### `curl`

```bash
# List active tasks
curl http://localhost:3000/api/v1/task

# Search tasks
curl "http://localhost:3000/api/v1/task/search?q=explicit"

# Add a new task (custom `add` -> POST convention)
curl -X POST http://localhost:3000/api/v1/task \
  -H 'content-type: application/json' \
  -d '{"title":"Ship Pierko 0.1"}'

# Fetch by query parameter (inferIdPath: false)
curl "http://localhost:3000/api/v1/task/by-id?id=<TASK_ID>"

# Replace a task (custom `replace` -> PUT convention)
curl -X PUT http://localhost:3000/api/v1/task/<TASK_ID> \
  -H 'content-type: application/json' \
  -d '{"title":"Ship Pierko 0.1","done":true}'

# Archive a task (custom `archive` -> POST convention)
curl -X POST http://localhost:3000/api/v1/task/<TASK_ID>/archive

# GraphQL query
curl -X POST http://localhost:3000/graphql \
  -H 'content-type: application/json' \
  -d '{"query":"{ fetchTasks { id title done archived } }"}'
```

### JetBrains HTTP Client

```http
### List tasks
GET http://localhost:3000/api/v1/task

### Search tasks
GET http://localhost:3000/api/v1/task/search?q=conventions

### Add task
POST http://localhost:3000/api/v1/task
Content-Type: application/json

{
  "title": "Ship Pierko 0.1"
}

### GraphQL
GRAPHQL http://localhost:3000/graphql

query {
  fetchTasks(includeArchived: true) {
    id
    title
    done
    archived
  }
}
```

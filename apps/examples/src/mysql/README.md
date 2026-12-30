# MySQL Example (`mysql2`)

Showcases Pierko with MySQL (`mysql2`): `datetime` columns, native MySQL `json` columns, and overriding `db.defaultColumnTypes` (storing `[String]` arrays with `'simple-array'` instead of MySQL's default `'json'`).

## Prerequisites

Start MySQL using the included Docker Compose file:

```bash
docker compose -f apps/examples/docker-compose.yml up -d mysql
```

(Or configure `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_USER`, `MYSQL_PASSWORD`, and `MYSQL_DATABASE`.)

## Run

```bash
yarn nx serve examples -c mysql
```

## Try It Out

### `curl`

```bash
# Create an event (datetime + native JSON metadata + simple-array tags)
curl -X POST http://localhost:3000/event \
  -H 'content-type: application/json' \
  -d '{
    "title": "Pierko v0.1 Launch Party",
    "startsAt": "2026-06-15T18:00:00.000Z",
    "tags": ["nodejs", "graphql", "rest"],
    "metadata": { "location": "Prague", "organizer": "Pierko Team", "capacity": 120 }
  }'

# List events
curl http://localhost:3000/event

# GraphQL query
curl -X POST http://localhost:3000/graphql \
  -H 'content-type: application/json' \
  -d '{"query":"{ listEvents { id title startsAt tags metadata { location organizer capacity } } }"}'
```

### JetBrains HTTP Client

```http
### Create event
POST http://localhost:3000/event
Content-Type: application/json

{
  "title": "Pierko v0.1 Launch Party",
  "startsAt": "2026-06-15T18:00:00.000Z",
  "tags": ["nodejs", "graphql", "rest"],
  "metadata": { "location": "Prague", "organizer": "Pierko Team", "capacity": 120 }
}

### List events
GET http://localhost:3000/event

### GraphQL
GRAPHQL http://localhost:3000/graphql

query {
  listEvents {
    id
    title
    startsAt
    tags
    metadata { location organizer capacity }
  }
}
```

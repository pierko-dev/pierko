# Basic Example (Zero-Config Discovery & `@Property` Types)

A zero-configuration Pierko application calling `await pierko()` with no arguments. It demonstrates:

- Both recommended resolver folder layouts:
  - Flat (`resolvers/health/`) for small resolvers
  - Grouped (`resolvers/user/actions/`) for larger CRUD resolvers
- A rich `User` entity using `WithTimestamps`, `WithVersion`, and every `@Property` type (`String`, `Int`, `Float`, `Boolean`, `Date`, `[String]`, nullable fields, default values, and a nested `Address` `PierkoObject`).
- Dual REST + GraphQL endpoints exposed automatically from a single set of Actions.

## Run

```bash
yarn nx serve examples
# or explicitly:
yarn nx serve examples -c basic
```

Server starts on `http://localhost:3000` (override with `PORT=...`).

## Endpoints

| Resolver         | Action       | REST                       | GraphQL                            |
| ---------------- | ------------ | -------------------------- | ---------------------------------- |
| `HealthResolver` | `getHealth`  | `GET /health`              | `Query.getHealth`                  |
| `UserResolver`   | `listUsers`  | `GET /user?search=...`     | `Query.listUsers(search: String)`              |
| `UserResolver`   | `getUser`    | `GET /user/:id`            | `Query.getUser(id: ID!)`                       |
| `UserResolver`   | `createUser` | `POST /user` (`201`)       | `Mutation.createUser(input: CreateUserInput!)` |
| `UserResolver`   | `updateUser` | `PATCH /user/:id`          | `Mutation.updateUser(input: UpdateUserInput!)` |
| `UserResolver`   | `deleteUser` | `DELETE /user/:id` (`204`) | `Mutation.deleteUser(id: ID!)`                 |

## Try It Out

### `curl`

```bash
# Health check
curl http://localhost:3000/health

# List users (optional search filter)
curl "http://localhost:3000/user?search=ada"

# Get a single user
curl http://localhost:3000/user/1

# Create a user with defaults + nested Address object
curl -X POST http://localhost:3000/user \
  -H 'content-type: application/json' \
  -d '{
    "name": "Grace Hopper",
    "age": 42,
    "rating": 4.9,
    "tags": ["compiler", "cobol"],
    "address": { "city": "New York", "country": "US" }
  }'

# Update a user (increments version)
curl -X PATCH http://localhost:3000/user/1 \
  -H 'content-type: application/json' \
  -d '{"bio":"Mathematician and writer"}'

# Delete a user
curl -i -X DELETE http://localhost:3000/user/2

# GraphQL query
curl -X POST http://localhost:3000/graphql \
  -H 'content-type: application/json' \
  -d '{"query":"{ getHealth { ok userCount } listUsers { id name age rating active tags address { city country } version } }"}'
```

### JetBrains HTTP Client

```http
### Health check
GET http://localhost:3000/health

### List users
GET http://localhost:3000/user?search=ada

### Create user
POST http://localhost:3000/user
Content-Type: application/json

{
  "name": "Grace Hopper",
  "age": 42,
  "rating": 4.9,
  "tags": ["compiler", "cobol"],
  "address": { "city": "New York", "country": "US" }
}

### GraphQL query
GRAPHQL http://localhost:3000/graphql

query {
  getHealth { ok userCount }
  listUsers {
    id
    name
    age
    rating
    active
    joinedAt
    tags
    bio
    address { city country postalCode }
    version
  }
}
```

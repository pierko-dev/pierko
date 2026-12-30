# Guards & Error Handling

Demonstrates Pierko's 3-tier guard chain (Global -> Resolver -> Action), built-in `HttpError` subclasses, custom REST error formatting via `router.rest.onError`, and GraphQL `maskedErrors`.

## What This Showcases

- **3-tier `WithGuards` execution order** (runs on both REST and GraphQL):
  1. Global (`defaults.guards`): `requireApiKey` checks `x-api-key: demo-key`
  2. Resolver (`NoteResolver`): `requireAuthenticated` checks `Authorization: Bearer <token>` (`user-token`, `editor-token`, or `admin-token`)
  3. Action (`CreateNoteAction`, `DeleteNoteAction`): `requireRole('editor' | 'admin')`
- **`HttpError` subclasses**: `BadRequestError` (400), `UnauthorizedError` (401), `ForbiddenError` (403), `NotFoundError` (404), `ConflictError` (409), `UnprocessableEntityError` (422).
- **Custom `router.rest.onError`**: wraps every REST error in a structured `{ ok: false, status, code, message, details, path, timestamp }` envelope.
- **GraphQL `maskedErrors: true`**: exposes `HttpError` messages cleanly while masking unexpected `Error`s (such as `triggerCrash`) as `"Unexpected error."`.

## Run

```bash
yarn nx serve examples -c guards-and-errors
```

## Try It Out

### `curl`

```bash
# 1. Missing API key -> 401 from global guard
curl -i http://localhost:3000/notes

# 2. Valid API key, missing Bearer token -> 401 from resolver guard
curl -i http://localhost:3000/notes \
  -H 'x-api-key: demo-key'

# 3. Authenticated viewer -> 200 OK
curl -i http://localhost:3000/notes \
  -H 'x-api-key: demo-key' \
  -H 'authorization: Bearer user-token'

# 4. Viewer trying to create a note -> 403 Forbidden from action guard
curl -i -X POST http://localhost:3000/notes \
  -H 'content-type: application/json' \
  -H 'x-api-key: demo-key' \
  -H 'authorization: Bearer user-token' \
  -d '{"title":"New Note","content":"Hello"}'

# 5. Editor creating a duplicate title -> 409 Conflict
curl -i -X POST http://localhost:3000/notes \
  -H 'content-type: application/json' \
  -H 'x-api-key: demo-key' \
  -H 'authorization: Bearer editor-token' \
  -d '{"title":"Release Checklist","content":"Duplicate"}'

# 6. Editor creating a valid note -> 201 Created
curl -i -X POST http://localhost:3000/notes \
  -H 'content-type: application/json' \
  -H 'x-api-key: demo-key' \
  -H 'authorization: Bearer editor-token' \
  -d '{"title":"Launch Notes","content":"Ready for v0.1"}'

# 7. Admin deleting a note -> 204 No Content
curl -i -X DELETE http://localhost:3000/notes/note-1 \
  -H 'x-api-key: demo-key' \
  -H 'authorization: Bearer admin-token'

# 8. Unexpected error -> masked by custom REST onError (500) and GraphQL maskedErrors
curl -i http://localhost:3000/notes/crash \
  -H 'x-api-key: demo-key' \
  -H 'authorization: Bearer user-token'

curl -X POST http://localhost:3000/graphql \
  -H 'content-type: application/json' \
  -H 'x-api-key: demo-key' \
  -H 'authorization: Bearer user-token' \
  -d '{"query":"{ triggerCrash { id } }"}'
```

### JetBrains HTTP Client

```http
### List notes (viewer)
GET http://localhost:3000/notes
x-api-key: demo-key
Authorization: Bearer user-token

### Create note (editor)
POST http://localhost:3000/notes
Content-Type: application/json
x-api-key: demo-key
Authorization: Bearer editor-token

{
  "title": "Launch Notes",
  "content": "Ready for v0.1"
}

### Trigger masked error over GraphQL
GRAPHQL http://localhost:3000/graphql
x-api-key: demo-key
Authorization: Bearer user-token

query {
  triggerCrash { id }
}
```

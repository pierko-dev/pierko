# Pierko

> The lightweight Node.js framework that gets out of your way.

Pierko is a TypeScript-first Node.js backend framework built on **Hono**, **GraphQL Yoga**, **TypeGraphQL**, and **TypeORM**. Define your entities, trait-composed actions, and resolvers once and serve them over both **REST** and **GraphQL**.

## Highlights

- **Composable Entities & DTOs** — `Entity(...traits)` with UUID primary keys, `WithTimestamps`, `WithSoftDelete`, `WithVersion`, `WithTotalCount`, `createEntityTrait`, driver-aware SQL column types, `@Property` relations, and `PierkoObject` DTOs.
- **Transport-Agnostic Actions** — `Action(...)` and `Action.Returning(...)` with flat `@Property` inputs, automatic type coercion & multi-error validation, route/status/REST binding traits (`WithRoute`, `WithStatusCode`, `WithPathParams`, `WithQuery`, `WithHeaders`, `WithBody`, `WithFullBody`), schema metadata traits, and `DisabledAction`.
- **Convention-Driven Resolvers** — `Resolver.For(Entity)` and `Resolver(...)` with automatic HTTP method, `/:id` path, and GraphQL query/mutation inference, plus static entity methods and global `db` access.
- **Dual Transports** — Simultaneous Hono REST and GraphQL Yoga endpoints with per-action/resolver `WithTransports`, `WithResponseHeaders`, and `WithCacheControl`.
- **Guards, Errors & Relay** — Shared `WithGuards` across REST and GraphQL, structured `HttpError` subclasses (`BadRequestError`, `UnauthorizedError`, `ForbiddenError`, `NotFoundError`, `ConflictError`, `UnprocessableEntityError`), and Relay `Node`, Global IDs, `Edge`, `Connection`, and lazy `totalCount`.

## Quick Example

```ts
import {
  Action,
  Entity,
  NotFoundError,
  pierko,
  Property,
  Resolver,
  WithStatusCode,
  WithTimestamps,
} from 'pierko';

export class User extends Entity(WithTimestamps) {
  @Property(() => String)
  name!: string;
}

export class GetUserAction extends Action.Returning(() => User) {
  @Property(() => String)
  id!: string;

  async handle() {
    const user = await User.findOneBy({ id: this.id });
    if (!user) throw new NotFoundError(`User "${this.id}" not found`);
    return user;
  }
}

export class CreateUserAction extends Action.Returning(() => User, WithStatusCode(201)) {
  @Property(() => String)
  name!: string;

  async handle() {
    return User.create({ name: this.name }).save();
  }
}

export class UserResolver extends Resolver.For(User) {
  getUser = GetUserAction; // GET /user/:id  + GraphQL Query.getUser
  createUser = CreateUserAction; // POST /user     + GraphQL Mutation.createUser
}

await pierko({
  port: 3000,
  db: {
    entities: [User],
    mainSource: { type: 'better-sqlite3', database: ':memory:', synchronize: true },
  },
  router: { resolvers: [UserResolver] },
});
```

## License

MIT

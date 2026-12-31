![Pierko - The lightweight Node.js framework that gets out of your way.](./apps/docs/public/og.png)

# Pierko

> The lightweight Node.js framework that gets out of your way.

Pierko is a TypeScript-first Node.js backend framework built on **Hono**, **GraphQL Yoga**, **TypeGraphQL**, and **TypeORM**. Define entities, trait-composed actions, and resolvers once and expose them over both **REST** and **GraphQL**.

Read the documentation at **[pierko.dev](https://pierko.dev)**.

## Monorepo Layout

- [`packages/core`](./packages/core) - Core `pierko` package (entities, actions, traits, resolvers, REST & GraphQL routers, Relay pagination, database integration).
- [`apps/docs`](./apps/docs) - Documentation site (React Router + Fumadocs), deployed to [pierko.dev](https://pierko.dev).
- [`apps/examples`](./apps/examples) - Standalone runnable examples covering zero-config discovery, explicit imports, REST/GraphQL transports, guards & errors, Relay pagination, SQLite, PostgreSQL, and MySQL.

## Examples

Browse [`apps/examples`](./apps/examples/README.md) to explore standalone Pierko apps for every major feature, or start the basic example right away.

```bash
yarn nx serve examples
```

## Common Commands

This workspace uses Nx and Yarn 4.

```bash
# Run full verification across projects
yarn nx run-many -t build typecheck lint test

# Core package tasks
yarn nx build pierko
yarn nx typecheck pierko
yarn nx lint pierko
yarn nx test pierko

# Example apps (default: basic; see apps/examples/README.md for all configurations)
yarn nx serve examples
yarn nx serve examples -c sqlite
yarn nx build examples

# Documentation site
yarn nx dev docs
yarn nx build docs
yarn nx typecheck docs
```

## License

MIT

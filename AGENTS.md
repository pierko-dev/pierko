# Pierko — Contributor & Agent Guidelines

## Workspace & Commands

This is an Nx monorepo managed with Yarn 4.

- Always run tasks through `yarn nx` rather than invoking raw `tsc`, `vitest`, or `oxlint`:
  - `yarn nx run-many -t build typecheck lint test`
  - `yarn nx test pierko`
  - `yarn nx build pierko`
  - `yarn nx typecheck pierko`
  - `yarn nx lint pierko`
- **Use Nx generators for workspace scaffolding and refactors.** When creating, moving, renaming, or removing apps and packages, use the built-in Nx generators or their shorthands (e.g. `yarn nx g mv` / `@nx/workspace:move`, `yarn nx g rm` / `@nx/workspace:remove`, etc.) instead of manually moving folders and hand-editing config files.

## TypeScript & Code Style

- **Prefer type inference over annotations.** Omit explicit return types and `as` type casts unless strictly required by TypeScript (for example, `.d.ts` declaration emit referencing module-private symbols, or type predicates `value is T`).
- **Prefer small, explicit functions over polymorphic or overloaded signatures** when splitting them lets TypeScript infer exact input/output types without casts or conditional return types.
- **Avoid unnecessary mutable state (`let` / loops)** when `const`, expressions, or recursion express the same logic cleanly.
- **Avoid reimplementing upstream helpers.** Re-export existing library utilities directly (e.g. `connectionFromArray` / `connectionFromPromisedArray` from `graphql-relay`) instead of wrapping them identically.

## Public API & Architecture

- **Keep `packages/core/src/index.ts` minimal.** Only export public consumer-facing APIs. Do not leak internal symbols (`PIERKO_*`), internal guards, or internal helper types from the package entrypoint.
- **Colocate unit tests 1:1** next to their implementation files (`<name>.ts` ↔ `<name>.spec.ts`), keeping each spec focused on its corresponding module.

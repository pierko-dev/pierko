# PostgreSQL Example (`pg`)

Showcases Pierko with PostgreSQL (`pg`): native `timestamptz`, `jsonb`, native PostgreSQL arrays (`varchar[]`), TypeORM relations, and `defaultColumnTypes`.

## Prerequisites

Start PostgreSQL using the included Docker Compose file.

```bash
docker compose -f apps/examples/docker-compose.yml up -d postgres
```

(Or set `DATABASE_URL=postgres://user:pass@host:5432/db`.)

## Run

```bash
yarn nx serve examples -c postgres
```

## Try It Out

### `curl`

```bash
# Create a category
curl -X POST http://localhost:3000/category \
  -H 'content-type: application/json' \
  -d '{"slug":"keyboards","name":"Mechanical Keyboards"}'

# Create a product with native PG array (`labels`), `jsonb` (`specs`), `timestamptz` (`releasedAt`), and relation
curl -X POST http://localhost:3000/product \
  -H 'content-type: application/json' \
  -d '{
    "sku": "KB-65-BLK",
    "name": "Pierko 65%",
    "priceCents": 14900,
    "labels": ["hot-swap", "wireless", "qmk"],
    "specs": { "weightGrams": 820, "dimensions": "315x110x32mm", "warrantyMonths": 24 },
    "categorySlug": "keyboards"
  }'

# List products
curl http://localhost:3000/product

# GraphQL query
curl -X POST http://localhost:3000/graphql \
  -H 'content-type: application/json' \
  -d '{"query":"{ listProducts { id sku name priceCents labels releasedAt specs { weightGrams dimensions } category { name } } }"}'
```

### JetBrains HTTP Client

```http
### Create category
POST http://localhost:3000/category
Content-Type: application/json

{
  "slug": "keyboards",
  "name": "Mechanical Keyboards"
}

### Create product
POST http://localhost:3000/product
Content-Type: application/json

{
  "sku": "KB-65-BLK",
  "name": "Pierko 65%",
  "priceCents": 14900,
  "labels": ["hot-swap", "wireless", "qmk"],
  "specs": { "weightGrams": 820, "dimensions": "315x110x32mm", "warrantyMonths": 24 },
  "categorySlug": "keyboards"
}

### GraphQL
GRAPHQL http://localhost:3000/graphql

query {
  listCategories {
    id
    slug
    name
    products { id sku name labels }
  }
}
```

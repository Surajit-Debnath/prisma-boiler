# Prisma 8 + Express + TypeScript + PostgreSQL

A beginner-friendly setup guide for a Windows PowerShell development environment, using Prisma `8.0.0-rc.40`, Node.js, npm and PostgreSQL 17 in Docker. The backend is compiled with TypeScript and executed with Node.js.

## 1. Prerequisites

- Node.js 24.11+ on the Node 24 release line
- npm, Docker Desktop and Docker Compose
- VS Code (recommended)

```powershell
node -v
npm -v
docker --version
docker compose version
docker ps
```

Start Docker Desktop if `docker ps` cannot connect to the engine.

## 2. Start PostgreSQL locally

If you already created `postgres-local`, reuse it:

```powershell
docker ps -a
docker start postgres-local
```

Otherwise create it once:

```powershell
docker pull postgres:17
docker run --name postgres-local -e POSTGRES_USER=postgres -e POSTGRES_PASSWORD=admin123 -e POSTGRES_DB=mydb -p 127.0.0.1:5433:5432 -v postgres_data:/var/lib/postgresql/data --restart unless-stopped -d postgres:17
```

| Setting | Value |
|---|---|
| Host | localhost |
| Host port | 5433 |
| Container port | 5432 |
| User | postgres |
| Password | admin123 (local example only) |
| Database | mydb |
| Volume | postgres_data |

Port 5433 avoids conflicts with an existing PostgreSQL installation. The named volume preserves database files when the container is removed. Binding to 127.0.0.1 limits host network exposure.

```powershell
docker logs postgres-local
docker exec postgres-local pg_isready -U postgres -d mydb
Test-NetConnection localhost -Port 5433
```

Inspect the database:

```powershell
docker exec -it postgres-local psql -U postgres -d mydb
```

```sql
SELECT version();
\l
\dt
\q
```

This guide assumes `mydb` has no application tables. If it already has tables you want to retain, create a separate database (for example `CREATE DATABASE prisma8_dev;` in psql) and change the URL below accordingly. Do not reset an existing database just to follow this guide.

### Optional: Docker Compose instead of docker run

Create `compose.yaml` in the project root (after creating the project in section 3):

```yaml
services:
  postgres:
    image: postgres:17
    container_name: postgres-local
    restart: unless-stopped
    environment:
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: admin123
      POSTGRES_DB: mydb
    ports:
      - '127.0.0.1:5433:5432'
    volumes:
      - postgres_data:/var/lib/postgresql/data
    healthcheck:
      test: ['CMD-SHELL', 'pg_isready -U postgres -d mydb']
      interval: 10s
      timeout: 5s
      retries: 5
volumes:
  postgres_data:
    name: postgres_data
```

Use one method, not both. If switching from the container created above, stop and remove that container first (only if it is the intended container); its named volume remains. Then run `docker compose up -d`. `docker compose down` stops/removes the Compose containers; do not add `-v` unless you intend to erase the data.

## 3. Create the TypeScript backend

```powershell
mkdir prisma8-backend
cd prisma8-backend
npm init -y
npm pkg set type=module
npm install express dotenv cors
npm install -D typescript tsx @types/node @types/express @types/cors
npm install -D --save-exact prisma@8.0.0-rc.40
npx prisma --version
```

`-D` saves development dependencies. `--save-exact` pins the CLI to the version used in this guide. Keep the generated lockfile. Prisma 8 RC packages must be compatible with one another; do not randomly mix versions or bypass peer dependency errors.

## 4. Initialize Prisma 8

```powershell
npx prisma orm init --yes --target postgres --authoring psl --write-env
```

| Part | Meaning |
|---|---|
| npx | Executes the package's CLI |
| prisma | Prisma CLI |
| orm init | Scaffolds ORM configuration, runtime and contract files |
| --yes | Accepts default answers |
| --target postgres | Chooses PostgreSQL |
| --authoring psl | Uses Prisma Schema Language |
| --write-env | Creates an environment file if missing |

Initialization installs compatible runtime dependencies and emits starter contract artifacts. It does not start Docker or create application tables. Inspect the actual generated files and package versions. If a flag is rejected by your release, run `npx prisma orm init --help`.

Expected files (exact layout may vary):

```text
prisma8-backend/
├── src/
│   ├── prisma/
│   │   ├── contract.prisma
│   │   ├── contract.json
│   │   ├── contract.d.ts
│   │   └── db.ts
│   └── index.ts
├── migrations/          # after migration planning
├── prisma.config.ts
├── .env
├── .env.example
├── .gitignore
├── package.json
├── package-lock.json
└── tsconfig.json
```

## 5. Configure the database URL

Edit `.env` at the root:

```dotenv
PORT=3000
DATABASE_URL="postgresql://postgres:admin123@localhost:5433/mydb"
```

URL format: `postgresql://USER:PASSWORD@HOST:PORT/DATABASE`. Encode special characters in real passwords using URL encoding. This URL is for the backend running on Windows, not another container. In Compose, a containerized backend normally connects to service `postgres` on port 5432.

Keep the generated `prisma.config.ts`. Check that it loads `dotenv/config` and refers to the environment variable. Do not hardcode credentials in it.

## 6. Configure TypeScript for tsc -b

After initialization, edit `tsconfig.json`. Merge any necessary additional generated compiler options rather than removing them blindly.

```json
{
  "compilerOptions": {
    "target": "ES2023",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "rootDir": "./src",
    "outDir": "./dist",
    "strict": true,
    "esModuleInterop": true,
    "resolveJsonModule": true,
    "skipLibCheck": true,
    "types": ["node"],
    "noEmit": false,
    "noEmitOnError": true,
    "incremental": true
  },
  "include": ["src/**/*.ts"],
  "exclude": ["node_modules", "dist"]
}
```

- `NodeNext`: follows Node's ESM resolution rules; keep `"type": "module"` in package.json.
- `rootDir` / `outDir`: source files under src compile into dist.
- `resolveJsonModule`: allows importing the generated JSON contract.
- `noEmitOnError`: prevents emitting new JS when type checking fails.
- `include`: excludes root-level Prisma CLI config from the app build. The CLI loads it separately.

Use `.js` extensions for relative imports in your TypeScript source when targeting Node ESM. TypeScript resolves those imports to the source `.ts` files during compilation.

## 7. Define a database model

For a fresh database, replace the starter contract in `src/prisma/contract.prisma` with this simple example. Keep the Prisma 8 directive and namespace.

```prisma
// use prisma-8

namespace public {
  model User {
    id        Int      @id @default(autoincrement())
    name      String
    email     String   @unique
    createdAt DateTime @default(now())
  }
}
```

`@id` marks the primary key, `autoincrement()` generates numeric IDs, `@unique` enforces unique email addresses in PostgreSQL, and `now()` sets the creation time. Do not replace a contract for a database that already contains application data without reviewing the changes.

## 8. Generate contract and create migration

Run each command from the project root:

```powershell
npx prisma contract emit
npx prisma migration plan --name init
npx prisma db migrate
npx prisma db verify
```

1. Emit: generate contract JSON and TypeScript types.
2. Plan: prepare migration files; inspect them before applying.
3. Migrate: apply the planned changes to PostgreSQL.
4. Verify: compare database schema with the contract.

Use this migration-based workflow consistently; do not also run `db init` against the same database as an independent initialization step. If the RC differs, inspect `npx prisma migration plan --help` and `npx prisma db --help`.

Verify actual tables:

```powershell
docker exec -it postgres-local psql -U postgres -d mydb
```

```sql
\dt
SELECT * FROM "User";
\q
```

## 9. Database runtime

Prefer the generated `src/prisma/db.ts` from your exact installed version. Check that it loads the environment and passes the connection URL to the runtime. The documented pattern is:

```typescript
import 'dotenv/config';
import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';
import type { Contract } from './contract.d.js';
import contractJson from './contract.json' with { type: 'json' };

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is missing');

export const contract = contractFromJson<Contract>(contractJson);
export const db = postgres({ contract, url });
```

If your RC scaffold uses different imports, retain those and adapt the environment binding using its generated reference. The CLI config and runtime connection are separate concerns. Do not use the Prisma 7 `new PrismaClient()` pattern here.

## 10. Create the Express server

Create `src/index.ts`:

```typescript
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { db } from './prisma/db.js';

const app = express();
const port = Number(process.env.PORT ?? 3000);
app.use(cors()); // Restrict allowed origins before production deployment.
app.use(express.json());

app.get('/', (_req, res) => {
  res.json({ message: 'Backend is running' });
});

app.get('/api/users', async (_req, res) => {
  try {
    const users = await db.orm.public.User.limit(100).all();
    res.json(users);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to fetch users' });
  }
});

app.post('/api/users', async (req, res) => {
  try {
    const { name, email } = req.body ?? {};
    if (typeof name !== 'string' || !name.trim() ||
        typeof email !== 'string' || !email.includes('@')) {
      res.status(400).json({ message: 'Valid name and email required' });
      return;
    }
    const user = await db.orm.public.User.create({
      name: name.trim(),
      email: email.trim().toLowerCase()
    });
    res.status(201).json(user);
  } catch (error) {
    console.error(error);
    res.status(500).json({ message: 'Unable to create user' });
  }
});

async function start() {
  await db.orm.public.User.limit(1).all();
  app.listen(port, '127.0.0.1', () => {
    console.log(`Server running at http://localhost:${port}`);
  });
}

start().catch(async (error) => {
  console.error('Startup failed:', error);
  try { await db.close(); } finally { process.exit(1); }
});
```

The startup query checks connectivity and that the User table is usable. This is a learning API: add stronger validation, authentication, pagination and version-specific unique-constraint handling (HTTP 409) before production use.

## 11. Set package.json scripts

Merge these into your existing scripts; retain other generated scripts and dependencies.

```json
{
  "scripts": {
    "dev": "tsc -b && node ./dist/index.js",
    "dev:watch": "tsx watch src/index.ts",
    "build": "tsc -b",
    "start": "node ./dist/index.js",
    "typecheck": "tsc --noEmit",
    "db:emit": "prisma contract emit",
    "db:plan": "prisma migration plan",
    "db:migrate": "prisma db migrate",
    "db:verify": "prisma db verify"
  }
}
```

`tsc -b` builds/type-checks the project in build mode; `&&` runs Node only after a successful build. This dev script does not watch files. `tsx watch` restarts on edits but does not type-check. Run type checking separately when using watch mode.

```powershell
npm run build
Get-ChildItem dist -Recurse
Test-Path dist/index.js
Test-Path dist/prisma/contract.json
npm run dev
```

Both paths should return True. TypeScript normally emits the imported JSON asset; if it is absent, check `resolveJsonModule` and build configuration. If needed, copy the asset with `Copy-Item src/prisma/contract.json dist/prisma/contract.json` after building and automate that copy for future builds. Generated `.d.ts` files are compile-time only.

## 12. Test the backend

Keep the server running and use a second PowerShell terminal:

```powershell
Invoke-RestMethod http://localhost:3000/
Invoke-RestMethod -Method Post -Uri http://localhost:3000/api/users -ContentType 'application/json' -Body (@{name='Test User';email='test@example.com'} | ConvertTo-Json)
Invoke-RestMethod http://localhost:3000/api/users
```

POST should return the new user with status 201. GET should return an array of users. Use a different email on repeated POST tests because email is unique.

## 13. Future schema changes

For example, add `phone String?` inside User to introduce an optional field. Then:

```powershell
npm run db:emit
npm run db:plan -- --name add_phone
npm run db:migrate
npm run db:verify
npm run dev
```

Stop an already running dev server with Ctrl+C before restarting. Commit migration files and generated contract artifacts so other developers can reproduce the database and build. Never change applied migration history casually.

## 14. Git and reproducibility

Merge the following into `.gitignore`:

```gitignore
node_modules/
dist/
.env
.env.*
!.env.example
*.tsbuildinfo
```

Keep `.env.example` with placeholder credentials, the package lockfile, source code, Prisma config, contracts and migration directory. Never commit actual secrets. On another machine, use `npm ci`, configure the environment, start the database, apply committed migrations and build the app. Do not generate a fresh initial migration for every clone.

## 15. Troubleshooting

| Error | What to check |
|---|---|
| Docker daemon unavailable | Start Docker Desktop and retry docker ps |
| Container name already in use | Inspect docker ps -a; reuse the intended container |
| Port already allocated | Check host port; choose another free port and update DATABASE_URL |
| Password authentication failed | Check existing volume credentials; POSTGRES_PASSWORD only initializes a new data directory |
| Postgres binding not configured | Load dotenv and pass DATABASE_URL to runtime |
| Connection refused or timeout | Check docker logs, pg_isready, port 5433 and environment |
| rootDir error | Limit application tsconfig include to src/**/*.ts |
| ESM / CommonJS error | Set type=module, use NodeNext, and relative .js imports |
| Cannot find contract.json | Run contract emit and ensure JSON exists in dist |
| Model missing from generated types | Re-emit contract after editing PSL |
| Table missing | Apply and verify migrations against the intended database |
| Unknown Prisma command | Check local prisma version and command --help; RC APIs may differ |

For native psql, if installed, verify the host connection with `psql -h localhost -p 5433 -U postgres -d mydb`. Unlike `docker exec`, this tests access through the published host port.

## 16. Prisma 7 vs Prisma 8 quick reference

| Task | Prisma 7 | Prisma 8 |
|---|---|---|
| ORM setup | prisma init | prisma orm init |
| Model source | schema.prisma | contract.prisma |
| Generate | prisma generate | prisma contract emit |
| Prepare migration | prisma migrate dev | prisma migration plan |
| Apply migration | prisma migrate deploy | prisma db migrate |
| Read users | prisma.user.findMany() | db.orm.public.User.all() |

These are comparable tasks, not interchangeable commands. Prisma 7 migrate dev also applies migrations, whereas Prisma 8 separates planning and application.

## 17. Daily workflow

```powershell
docker start postgres-local
npm run dev
```

After code changes, stop and restart `npm run dev`, or use `npm run dev:watch`. After contract changes, emit, plan, migrate and verify first. To stop the database: `docker stop postgres-local`.

## References and verification notes

- [Prisma ORM initialization](https://www.prisma.io/docs/cli/orm-init)
- [Add Prisma and PostgreSQL to an existing app](https://www.prisma.io/docs/prisma-orm/quickstart/existing-app/postgresql)
- [Generating migrations](https://www.prisma.io/docs/orm/migrations/generating-a-migration)
- [PostgreSQL Docker image](https://hub.docker.com/_/postgres)
- [TypeScript TSConfig reference](https://www.typescriptlang.org/tsconfig/)

The setup uses the user's reported Prisma 8.0.0-rc.40 and existing Docker port 5433. The Prisma workflow was checked against official Prisma 8 documentation on December 11, 2026; the sample has not been executed against the exact RC or the user's local database. Generated scaffolding is the authoritative starting point for RC-specific imports and configuration. The example credentials, simple User model, Express framework and local-only server binding are deliberate development defaults, not production requirements.

# RBAC Starter — Implementation Plan & Progress

> Reusable, production-quality RBAC starter (**node-rbac-api** + **rbac-web**).
> Status: **Phases 1, 3 & 4 Complete — Next up: Phase 2 (Backend Tests) & Phase 5 (Polish & READMEs)**

---

## Current State Audit

### Backend — `./node-rbac-api`
- Stack: Node `v24.22.0`, Express `5.3.0`, Mongoose `9.13.6`, Zod `4.6.7`, bcrypt `6.0.0`, Helmet `9.0.0`, `express-rate-limit` `8.7.6`, ES modules.
- Existing files (all read, will be extended rather than rewritten):
  - `src/models.js` — `Project`, `User`, `Permission`, `Role`, `Membership`, `Menu`, `Session` (TTL), `AuditLog`.
  - `src/permissions.js` — `getPermissions(userId, projectId)` (role + active allow − deny; super admin gets all active permissions).
  - `src/auth.js` — `login`, `auth` (SHA-256 session token lookup), `authorize(key)`.
  - `src/admin.js` — `POST /roles`, `PUT /roles/:id`, `POST /users`, `PUT /users/:id/access`, privilege check & audit log helpers.
  - `src/seed.js` — idempotent seed for default project, 4 permissions, super admin, `/products` menu.
  - `src/server.js` — helmet, json, rate-limited `/login`, `/logout`, `/me/menus`, `/admin`, error handler, port `3000`.
- Env keys present (values not read): `MONGO_URL`, `PROJECT_KEY`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`.
- `.gitignore`: ignores `node_modules`, `.env`, `.opencode/*` (will add `.env.local`, `!.env.example`).
- Git: **no `.git` inside `node-rbac-api/` yet** (it is currently tracked by the root repo `/home/rimon/Desktop/Personal_Projects/node-rbac/.git`).

### Frontend — `./rbac-web`
- Stack: Next.js `16.5.3` (`cacheComponents: true`, `partialPrefetching: true`), React `19.3.1`, Tailwind CSS `4.3.3`, `motion` `15.0.3`, JSX, ESLint `10`.
- Existing files (all read):
  - `app/api/login/route.js` (currently blocks non-admins — will be removed) & `app/api/logout/route.js`.
  - `app/login/page.jsx` — glass card (`slate-950`, `violet-600` → `cyan-500`, `white/10` borders, `rounded-3xl`, floating blurred orbs).
  - `app/welcome/page.jsx` (`<Suspense>` around `cookies()` + fetch) & `app/welcome/WelcomeView.jsx` (simple card to redesign).
  - `app/page.jsx` (redirects `/` → `/welcome`), `app/layout.jsx` (Geist fonts), `app/globals.css`.
- Env keys present (values not read): `API_URL`.
- `.gitignore`: ignores `.env*` (will add `!.env.example` so `.env.example` can be committed).
- Git: own repo on `main` (`a1cd57a`), with uncommitted existing starter edits (`app/api/`, `app/login/`, `app/welcome/`, `package.json`, etc.).

---

## Git & Pre-Flight Decisions to Confirm
1. **Git repo layout:** Root folder has `.git` (with `origin` on GitHub) tracking `node-rbac-api/` and referencing `rbac-web/` as a nested git repo. Should I run `git init` inside `node-rbac-api/` as requested (making both folders independent repos), or commit `node-rbac-api` in the root repo and `rbac-web` in its own repo?
2. **Podman MongoDB replica set:** Transactions require a single-node replica set (`rs0`). I will provide the exact Podman commands to convert the `mongodb` container safely (without deleting data).
3. **Frontend icon package:** OK to install `lucide-react` in `rbac-web` for consistent sidebar/topbar/table icons?
4. **Backend test devDependency:** OK to install `supertest` in `node-rbac-api` for `node:test` + `supertest` tests?
5. **External permission check endpoint auth:** Protect `POST /check` with a shared `SERVICE_API_KEY` header (`X-Service-Key`, optional env) + `X-Project-Key`, or Bearer token? (Plan supports `X-Service-Key` for service-to-service checks.)

---

## Planned Phases & Tasks (1 task = 1 commit)

### Pre-Phase: Baseline & Hygiene
- [x] Update `.gitignore` in both folders (`node_modules`, `.next`, `.env`, `.env.local`, keep `.env.example`)
- [x] Add `.env.example` files in both folders
- [x] Commit existing working code as baseline (`node-rbac-api` `41a50fb`, `rbac-web` `8c11428`)

### Phase 1: Backend APIs (`node-rbac-api`)
- [x] Extract `src/app.js` factory (imported by `src/server.js`), centralized config (`src/config.js`), Zod validation helper, consistent JSON errors (`{ message, code, details? }`), helmet & rate limiters (`1e42161`, `2582ae1`)
- [x] Extend `src/models.js` (keep existing schemas compatible): `key`/`slug` & `description` fields, `isActive` soft-deactivate, `Menu` auto-permission link & `isSystem` flag, `AuditLog` indexes & metadata, `Session` userId & unique tokenHash indexes (`e0fa4e7`)
- [x] Add `src/rbac/` helpers: `withTransaction` (MongoDB session/transaction wrapper), `writeAuditLog`, `resolveProject` middleware (`X-Project-Key` header validation + membership check), privilege-hierarchy guards (`54bd161`, `927eef8`)
- [x] Extend `src/permissions.js`: `getPermissions`, `getEffectiveAccess` (role / active allow / expired allow / deny / final breakdown), `buildVisibleMenuTree` (hide parent when no visible children, disable globally, super-admin Settings safety net) (`70cefd0`)
- [x] Auth & account routes: `POST /login`, `POST /logout`, `GET /me`, `GET /me/menus`, `GET /me/dashboard`, `POST /me/password` (change own password + revoke all sessions) (`927eef8`)
- [x] CRUD APIs (paginated list, search, get, create, update, deactivate) inside transactions + audit logs (`0d48d25`):
  - [x] Projects (`/admin/projects` — super-admin only)
  - [x] Permissions (`/admin/permissions`)
  - [x] Roles (`/admin/roles`)
  - [x] Users (`/admin/users` — revoke sessions on deactivate, reset password w/ session revoke, never return hashes)
  - [x] Memberships (`/admin/memberships` & `/admin/users/:id/access` & `/admin/users/:id/menu-preview`)
- [x] Menus & Menu Access APIs (`2582ae1`):
  - [x] Menus CRUD (`/admin/menus` — auto-create `menu.<slug>.view` permission, prevent Settings lockout)
  - [x] Menu reorder (`PUT /admin/menus/reorder`)
  - [x] Menu access matrix (`GET/PUT /admin/menu-access` — roles × menus toggles) + per-user override (`PUT /admin/menu-access/user-override`)
- [x] Audit log list API (`GET /admin/audit-logs` with filters: action, actor, target, date range, search, pagination) (`2582ae1`)
- [x] External permission check endpoint (`POST /check` with `X-Project-Key` + `X-Service-Key` or Bearer token) (`2582ae1`)
- [x] Update `src/seed.js` (idempotent, all permissions, `menu.*.view`, default roles, full Settings menu tree, super admin) & `package.json` scripts (`1a11902`)
- [x] Phase 1 verification & checkpoint (syntax checks + helper smoke tests passed; waiting for user to proceed to Phase 2)

### Phase 2: Backend Tests (`node-rbac-api`)
- [ ] Install `supertest` and create `node:test` harness targeting separate `MONGO_TEST_URL` database
- [ ] Auth, login, logout, rate limit, validation & session revocation tests (password change, admin reset, deactivate)
- [ ] Access model tests (multi-role, allow, expired allow, deny wins, super admin, inactive entities, `X-Project-Key` isolation & membership)
- [ ] Security rule tests (escalation prevention, self-edit block, super-admin protection, last super-admin guard, higher-privilege reset block, no hash leaks)
- [ ] CRUD, pagination/search, menu auto-permission, reorder, menu access matrix, parent hiding, Settings lockout guard, transactions + audit logs, `/check` endpoint tests
- [ ] Run `npm test` — Phase 2 verification & checkpoint (report to user and wait)

### Phase 3: Layout, Auth & Welcome Page (`rbac-web`)
- [x] Single project config (`src/config/app.config.js`), `globals.css` theme tokens (`slate-950`, `violet-600` → `cyan-500`), root metadata, `MotionConfig reducedMotion="user"`, zero-dependency SVG `Icon.jsx` (`ba28664`)
- [x] Cookie-based server API helper (`src/lib/server-api.js`) + client `apiRequest` (`src/lib/api.js`) + Next.js proxy route handlers (`app/api/proxy/[...path]/route.js`, `app/api/project/route.js`) forwarding `Authorization` + `X-Project-Key` (`ba28664`, `7ee6abf`)
- [x] Remove "Admin access only" restriction in `app/api/login/route.js`; refine `app/login/page.jsx` preserving theme (`3f4121b`)
- [x] RBAC UI module (`src/rbac/`): `RbacProvider.jsx`, `usePermission()`, `<Can permission="...">`, `<RouteGuard>` (blocks direct URL access with 403 UI) (`3f4121b`)
- [x] Dashboard shell layout (`app/(dashboard)/layout.jsx` with `<Suspense>` around `cookies()`): fixed animated LEFT sidebar from menu API (nested items, icons, active highlight, expand/collapse, persisted mini icon-only mode, mobile slide-in drawer, user info & logout at bottom) + Topbar (breadcrumb, project switcher, profile menu & change password) (`d2d2f26`)
- [x] Redesigned Welcome page (`app/(dashboard)/welcome/page.jsx`): animated gradient hero with time-based greeting, real user name & roles, count-up glass stat cards (real data, permission-gated), quick action cards for accessible menus, recent activity from audit logs (permission-gated), floating ambient shapes, staggered entrance, hover lift, NO raw permission list (`bfa2f51`)
- [x] `npm run lint` & `npm run build` passed (`0` errors, `0` warnings, `18/18` routes built)

### Phase 4: Settings Pages (`rbac-web`)
- [x] Reusable glass UI primitives (`src/components/ui/`): GlassCard, DataTable (search + pagination), Modal, ConfirmDialog, Switch, Badge, Skeleton, EmptyState, ErrorState, Toast (`ba28664`)
- [x] Settings > Users (`app/(dashboard)/settings/users/page.jsx`) (`4fa3a91`)
- [x] Settings > Roles (`app/(dashboard)/settings/roles/page.jsx`) (`4fa3a91`)
- [x] Settings > Permissions (`app/(dashboard)/settings/permissions/page.jsx`) (`4fa3a91`)
- [x] Settings > Menus (`app/(dashboard)/settings/menus/page.jsx`) (`1aaeb53`)
- [x] Settings > Menu Access (`app/(dashboard)/settings/menu-access/page.jsx`) (`1aaeb53`)
- [x] Settings > User Access (`app/(dashboard)/settings/user-access/page.jsx`) (`24a12dc`)
- [x] Settings > Projects (`app/(dashboard)/settings/projects/page.jsx`) (`24a12dc`)
- [x] Settings > Audit Logs (`app/(dashboard)/settings/audit-logs/page.jsx`) (`24a12dc`)
- [x] Profile Change Password modal + sample `/products` route (guarded by `menu.products.view` & `product.view`) (`d2d2f26`, `bfa2f51`)
- [x] `npm run lint` & `npm run build` passed (`7ee6abf`)

### Phase 5: Polish & Docs
- [ ] Responsive, reduced-motion, 403/404/error state & accessibility pass across all views
- [ ] `node-rbac-api/README.md` (setup, Podman MongoDB replica set commands, env vars, API reference, "How to add a new module")
- [ ] `rbac-web/README.md` (setup, config, architecture, "How to add a new module")
- [ ] Final tests, lint, production build, and honest verification report in final reply

---

## Podman MongoDB 7 Single-Node Replica Set Commands
*(For MongoDB transactions — inspect your existing container first before changing it.)*

```bash
# 1. Inspect the existing container's mounts and ports so no data is lost
podman inspect mongodb --format '{{json .Mounts}}'
podman port mongodb

# 2. Stop and remove ONLY the container (keep the volume/data directory!)
podman stop mongodb
podman rm mongodb

# 3. Recreate it with --replSet rs0 using the SAME volume/bind-mount and port
#    (replace <VOLUME_OR_PATH> with the Source from step 1)
podman run -d --name mongodb \
  -p 27017:27017 \
  -v <VOLUME_OR_PATH>:/data/db \
  docker.io/library/mongo:7 \
  mongod --replSet rs0 --bind_ip_all

# 4. Initialize the single-node replica set once
podman exec -it mongodb mongosh --eval 'rs.initiate({_id:"rs0",members:[{_id:0,host:"localhost:27017"}]})'

# 5. Verify status (should show "myState": 1 / PRIMARY)
podman exec -it mongodb mongosh --eval 'rs.status().myState'
```

Update `MONGO_URL` in `node-rbac-api/.env` to include `?replicaSet=rs0` (or `&replicaSet=rs0` if query params already exist), and use a separate database name with `?replicaSet=rs0` for `MONGO_TEST_URL`.

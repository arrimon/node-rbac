# RBAC setup

## MongoDB (required: single-node replica set)

```bash
podman run -d --name mongodb -p 127.0.0.1:27017:27017 -v mongodata:/data/db docker.io/library/mongo:7 --replSet rs0
sleep 5
podman exec mongodb mongosh --quiet --eval 'rs.initiate({_id:"rs0",members:[{_id:0,host:"127.0.0.1:27017"}]})'
```

In `.env`: `MONGO_URL=mongodb://127.0.0.1:27017/rbac?replicaSet=rs0&directConnection=true`

After a reboot: `podman start mongodb`

## Optional settings

`node-rbac-api/.env`
- `ALLOW_REGISTRATION=true` lets anyone create an account (with no permissions). Default: false.
- `PROXY_SECRET=<long random value>` use the same value in `rbac-web/.env.local`, so rate limits see the real client IP.
- `TRUST_PROXY=1` only when a reverse proxy sits directly in front of the API.

In production, put a reverse proxy in front of Next.js that sets `X-Forwarded-For`.

## Tests

From `node-rbac-api` (uses the separate `rbac_test` database):

```bash
node --test --test-concurrency=1 test/rbac-fixes/*.test.js
```

## Adding a new module

1. In Settings > Permissions add `module.view`, `module.create` and so on.
2. In Settings > Menus add the menu with its path.
3. Create `rbac-web/app/(dashboard)/<path>/page.jsx` inside `<RouteGuard>`, and use `<Can>` for buttons.
4. Protect every new API route with `authorize('module.action')`.

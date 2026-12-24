# Testing

## Backend

Run inside the bench container from `frappe-bench`:

```bash
bench --site test.localhost run-tests --app xiii_core
bench --site test.localhost run-tests --app xiii_retail
bench --site test.localhost run-tests --app xiii_core --app xiii_retail
```

Coverage includes:

- `xiii_core`: company creation and settings, branch uniqueness, append-only audit events, entitlements, company/branch isolation, role-based read-only behavior, and S3 presigned upload/download scoping.
- `xiii_retail`: purchase receipt ledger postings, idempotency, moving-average valuation, negative-stock blocking, POS sale and return, ledger immutability.

Migrations must succeed on both sites:

```bash
bench --site development.localhost migrate
bench --site test.localhost migrate
```

## Web

```bash
cd web
npm run typecheck
npm run lint
npm test
npm run build
```

The browser E2E suite is defined in `web/e2e` and runs with Playwright:

```bash
npm run test:e2e
# live against a running bench + seeded credentials:
# E2E_LIVE=1 E2E_USER=Administrator E2E_PASSWORD=admin npm run test:e2e
```

## Mobile

```bash
cd mobile
npm run typecheck
npm run lint
# optional:
# npx expo-doctor
```

## Definition of done

A change is complete only when:

1. The relevant backend tests pass.
2. Migrations pass on a fresh site.
3. Web typecheck, lint, and build pass.
4. The affected web/mobile flow is exercised in a real browser or simulator, not just rendered.
5. Server-side permission and entitlement checks are covered by tests.

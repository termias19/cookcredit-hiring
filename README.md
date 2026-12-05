# CookCredit hiring

Employer workspaces, role applications, consented knife-skill recordings and human review. Hiring reuses the existing CookCredit assessment and original hand/knife overlay; it does not introduce another scorer.

- `backend/`: Flask API, PostgreSQL migrations, private storage and durable email/webhook outboxes.
- `frontend/`: React hiring workspace and same-origin assessment packaging.
- `public-site/`: public company, research, contact and hiring pages.
- `contact-service/`: existing website contact service.
- `deploy/`: targeted deployment/validation tools. Read their defaults before using them.

See [ARCHITECTURE.md](ARCHITECTURE.md) for the Hiring stack, trust boundaries,
integrations, recovery and automation limits. [OPERATIONS.md](OPERATIONS.md)
describes release tracing, errors, retention, capacity limits and rollback.
GitHub Actions runs backend/database tests, frontend tests, both frontend builds,
dependency audits and a secret scan. It does not automatically deploy production
or access real applicant data.

Read [SECURITY.md](SECURITY.md) for company isolation, seat permissions, evidence
access, audit coverage and known gaps. [AUTH_FLOW.md](AUTH_FLOW.md) describes account
creation and verification. These documents distinguish implemented controls from
customer journeys that still require live acceptance.

[HOME_SERVICES.md](HOME_SERVICES.md) describes the separate, disabled-by-default
Home cooking/cleaning backend and its staged acceptance gates. It does not add
customer booking routes to the live Hiring application.

## Local verification

Use Python3.12, Node22 and a disposable PostgreSQL/PostGIS16 database. Install `backend/requirements.txt` plus the pytest version pinned in `.github/workflows/ci.yml`, and run `npm ci` in frontend. Run `node --test tests/*.test.mjs` there. For backend integration tests set HIRING_TEST_DATABASE_URL to a localhost database owned by the dedicated `cookcredit_test` user, then run `python -m pytest tests -q` from backend. Never point test variables at production.

The initial public history is a reviewed source snapshot. Earlier private development history and operational receipts remain local and were not published. Public Firebase web identifiers are intentionally shipped by browsers; exact scanner exceptions do not cover private credentials.

## Private Hiring configuration

The backend reads one verified owner mailbox from `HIRING_OWNER_EMAIL`. Production releases must bind it to the private `COOKCREDIT_HIRING_OWNER_EMAIL` secret before enabling approvals or owner-only billing. Grant the serving identity access to that secret. Owner changes require updating private configuration and deploying a revision. The cook-application reviewer list uses its own `ADMIN_EMAILS` setting.

For staging operations, supply `HIRING_DEPLOY_ACCOUNT`, `HIRING_OWNER_EMAIL`, `HIRING_STAGING_TEST_EMAIL` and `GOOGLE_SMTP_USER` in the operator environment. Set `COOKCREDIT_ENGINE_WEB` to the existing engine web directory when preparing the assessment overlay.

In a publication checkout, enable the outgoing commit check with `git config core.hooksPath .githooks`. It runs before Git sends objects to the remote. Stage the public release files and run `python deploy/check_public_release.py` from the repository root before pushing. CI runs the same check alongside the full-history secret scan. Use reserved example domains for fixtures and keep deployment evidence outside the public checkout.

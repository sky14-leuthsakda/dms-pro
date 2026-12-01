# Repository guidance for AI agents

## Project at a glance

- This repository currently contains a server-rendered Django application.
- The backend is in `backend/` and uses Django 5.2, Python, and Django migrations.
- Django templates, static CSS, and vanilla JavaScript are in `frontend/`.
- The current Django apps are `accounts`, `documents`, and `signatures`.
- Database configuration is in `backend/core/settings.py`: `DATABASE_URL` takes precedence, then `DB_NAME` configures PostgreSQL, otherwise local development falls back to SQLite.
- `docker-compose.yml` runs PostgreSQL and Django for local development. Its backend command overrides the Dockerfile startup command and uses Django's development server.
- `mobile/` does not exist yet. Do not assume an Expo app, mobile API, or API authentication scheme is already implemented.

## Before making changes

- Read the relevant URL configuration, view, service/selector, model, template, and tests before editing.
- Check the working tree and preserve changes that are not part of the task.
- For every code change, first present a concise plan listing the files to edit and likely behavior impacts, then wait for the user's explicit `GO` or `Start` before editing. Revise the plan if requested.
- Keep changes focused. Do not migrate the existing web frontend to a JavaScript framework unless explicitly requested.
- Do not read, print, or commit `.env` files, credentials, encryption keys, or user document contents.
- Do not add or upgrade dependencies unless the task requires it. Update the relevant dependency manifest when a dependency is deliberately introduced.

## Git workflow

- Do not run `git add`, `git commit`, or `git push`. Provide suggested commands and a commit message for the developer to review and enter themselves.

## Backend conventions

- Follow the existing Django app boundaries and patterns: views handle HTTP, services hold operations, selectors hold query logic, and models define persisted data.
- Preserve Django form, CSRF, authentication, authorization, file validation, and encrypted-storage behavior.
- Add or update focused Django tests for behavior changes. Prefer the app's existing `tests.py` files unless there is a clear reason to create a test module.
- Do not expose model fields or document files through a new API without checking authorization and confidentiality rules.
- Treat any future mobile API as a separate, versioned JSON interface; do not make mobile clients depend on HTML templates or internal model details.

## Web frontend conventions

- The current frontend is Django Templates plus plain CSS and vanilla JavaScript, with Bootstrap loaded from a CDN.
- Preserve server-rendered behavior and existing URL names unless a task explicitly calls for a migration.
- Reuse `frontend/static/css/modern-dms.css` and existing template patterns for incremental UI work.
- Use the shared CSS variables there for primary colors, text colors, and typography; the system font pair is Lexend and Noto Sans Lao.
- Prefer the existing Bootstrap 5.3 grid and responsive utilities over adding another layout library for small UI changes.
- Use Bootstrap Icons instead of emoji for interface and document icons. Document-type icons should use the shared primary color.
- Keep interactions usable on small screens and accessible by keyboard; report loading, empty, and error states clearly.
- Add concise function comments/docstrings when changing or introducing functions if their responsibilities are not self-evident; do not bulk-comment unrelated functions.

## Future Expo mobile app

- If an Expo app is added, keep it isolated in its own directory (for example, `mobile/`) with its own `package.json` and TypeScript configuration.
- Agree on the API contract, authentication flow, file transfer behavior, and API base URL configuration before implementing mobile features.
- Keep mobile-specific screens and components in the app; share backend contracts through documented API schemas rather than copying Django implementation code.
- Never store passwords, access tokens, or document contents in insecure persistent storage. Use platform-appropriate secure storage for credentials/tokens.
- Add tests for API client behavior and critical screens as the mobile app is introduced.

## Runtime and configuration notes

- `backend/start.sh` runs migrations, collects static files, and starts Gunicorn for a deployed WSGI application.
- The Dockerfile currently uses Python 3.11, while the README says Python 3.12+; treat this as a known mismatch and do not silently change supported versions.
- The Compose `build` configuration should be checked before relying on Docker commands; do not claim it works without validating it.
- SQLite is the local fallback, not an automatic substitute for reviewing production database and media-storage requirements.

## Validation

- Run the smallest relevant checks after a change. Common backend checks are `python manage.py check` and `python manage.py test`, run from `backend/`.
- For deployment or container changes, validate the Compose configuration and startup path if Docker tooling is available.
- For frontend changes, verify the affected template and interaction at desktop and mobile widths when browser testing is available.
- State clearly which checks were run and any that could not be run.

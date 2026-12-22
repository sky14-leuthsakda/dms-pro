# Repository Guidance for AI Agents

## Project Overview

- This repository contains a server-rendered Django web application and an Expo React Native mobile application.
- The Django backend is in `backend/` and uses Django 5.2, Python, and Django migrations.
- The web application is in `frontend/` and currently uses Django templates, vanilla JavaScript, Bootstrap, and legacy custom CSS.
- The Expo mobile application is in `mobile/` and uses React Native and TypeScript.
- The Django apps are `accounts`, `documents`, and `signatures`.
- Database configuration is in `backend/core/settings.py`: `DATABASE_URL` takes precedence, then `DB_NAME` configures PostgreSQL, otherwise local development falls back to SQLite.
- `docker-compose.yml` runs PostgreSQL and Django for local development.
- The mobile app currently calls API paths under `/api/v1/`, but the Django project does not yet expose the API contract required by the app. Do not treat a running Expo UI or mock data as proof that mobile is integrated with Django.
- Product scope, security gaps, clean architecture, and design tokens are documented under `docs/`: see [docs/README.md](docs/README.md), [docs/SPACE_SCOPE.md](docs/SPACE_SCOPE.md), [docs/PERMISSIONS_AND_SECURITY.md](docs/PERMISSIONS_AND_SECURITY.md), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), and [docs/DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md).
- Intended operational split (subject to task-level confirmation in Phase 3/5): the Web UI serves primarily as the Admin/management console (with permission-gated access where configured), while the Mobile app focuses on simple daily department workflows for Employees, Managers, and Executives (CEO) — storing/sending documents, using organization templates, and requesting or completing signatures.
- The target UI standards are Tailwind CSS + DaisyUI for Django templates and NativeWind + React Native Reusables for Expo. These are standards to adopt through planned work; check the current dependencies and configuration before assuming either stack is installed.
- The web theme currently uses blue `#2563EB`; this is the approved shared primary color. A canonical cross-client token source is planned. Until it exists, do not claim that web and mobile already share one implementation.

## Before Making Changes

- Read the relevant URL configuration, views, services/selectors, models, templates, tests, and existing documentation before editing.
- Check the working tree and preserve changes that are not part of the task.
- Before any code or documentation edit, present a concise plan listing the files to edit and likely behavior or documentation impacts. Wait for the user's explicit `GO` or `Start` before editing, and revise the plan if requested.
- Keep changes focused. Do not migrate Django templates to a JavaScript framework unless explicitly approved.
- Stay within the approved task and assigned app area. If the task requires a new API contract, authentication decision, cross-team change, or other unapproved scope, stop at the dependency, explain it, and request approval rather than inventing behavior or silently expanding the change.
- Do not read, print, or commit `.env` files, credentials, encryption keys, or user document contents.
- Do not add or upgrade dependencies unless the task requires it and the user has approved the dependency change. Update the relevant dependency manifest and lockfile together.

## Developer-Run Commands

- The developer runs all terminal and shell commands themselves. Do not execute terminal commands on the developer's behalf.
- When a command is useful, provide the exact command, its working directory, a Lao phonetic reading of the command/tool names, and a concise explanation of every command, argument, and flag plus the expected result.
- Explain unfamiliar code syntax and English technical terms in Lao when they are relevant to the task. Do not hide command execution behind scripts or tools.
- Report which checks the developer should run and what is known from editor diagnostics or prior validation. Do not claim a command was run unless the developer reports its result.

## Git and Pull Request Workflow

- `main` is the integration branch and must only receive reviewed changes through a Pull Request.
- Mobile developers work on a feature branch based on the latest `origin/main`, commit and push only that feature branch, then report the branch name and completed work to the backend/web maintainer.
- The backend/web maintainer owns creating or managing the Pull Request, reviewing it, and merging approved work into `main`. Mobile developers must not push to `main` or merge their own work.
- Pull Requests should state scope, affected app area, validation performed by the developer, and any API or configuration dependencies. Include screenshots or recordings for visible UI changes when practical.
- AI agents must not run `git add`, `git commit`, `git push`, or merge commands. Provide suggested commands only when requested, with explanations, and leave execution to the developer.

## Mobile Team Scope

- The repository is shared, but mobile contributors should work only in `mobile/` unless the maintainer explicitly assigns another area.
- A mobile contributor may clone the repository and install/run the mobile app from `mobile/`; they do not need to install Python, Docker, the Django backend, or web dependencies for mobile-only work.
- Keep mobile package installation and validation scoped to `mobile/`. Run `npm ci` when needed and `npx tsc --noEmit` for the required TypeScript check. Developers run terminal commands themselves and report the actual results.
- A successful Expo start or UI preview proves only that the client can run. It does not prove that Django API calls work. Check [docs/api/README.md](docs/api/README.md) and report missing endpoints instead of adding mock success or assuming an API contract.
- Mobile-facing text is Lao-only for the initial release. Add an English language selector only as a separately approved localization task.
- Use the approved SkyDocs brand (formerly DMS Pro) and the shared semantic theme tokens. Do not create a competing logo, duplicate color source, or page-specific styling system.

## API Ownership and Cross-Client Features

- The backend/web maintainer owns defining, implementing, and documenting the versioned mobile API, including authentication, permissions, request/response schemas, errors, and file transfer behavior.
- Mobile developers consume the approved contract in `docs/api/`; do not infer a production contract from local TypeScript interfaces, Django HTML routes, or web-only AJAX responses.
- API authentication is currently undecided. Do not implement token/session behavior or publish incomplete mobile routes as supported until the maintainer approves the authentication design.
- For a feature intended for both web and mobile, agree on behavior and API contract first, then coordinate backend, web, and mobile implementation. Keep each contributor's change within their assigned area and report integration dependencies.

## Backend Conventions

- Follow the Django app boundaries defined in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): views/API handle HTTP, `policies.py` centralizes RBAC and Space Scope checks, services hold transactional write operations, selectors hold read/query logic, and models define persisted data.
- Preserve Django form, CSRF, authentication, authorization, file validation, and encrypted-storage behavior.
- Add or update focused Django tests for behavior changes. Prefer the app's existing `tests.py` files unless there is a clear reason to create a test module.
- Do not expose model fields or document files through a new API without checking authorization and confidentiality requirements.
- Treat the mobile API as a separate, versioned JSON interface. Do not make mobile clients depend on HTML templates or internal model details.
- Write code comments, docstrings, and developer-facing documentation in English. Keep user-facing application text consistent with the product's localization.

## Web Frontend Conventions

- The existing web application uses Django templates and vanilla JavaScript. Preserve server-rendered behavior and existing URL names unless a task explicitly calls for a change.
- The target for new or refactored web UI is Tailwind CSS with DaisyUI components, while retaining Django templates. Do not introduce React, Vue, or another frontend framework without explicit approval.
- Avoid adding new page-specific custom CSS. Prefer Tailwind utilities and DaisyUI components. Use shared semantic theme tokens rather than hard-coded color values.
- Existing CSS in `frontend/static/css/modern-dms.css` is legacy code and must not be removed in a broad rewrite. Migrate one page or component at a time under the roadmap, verify behavior, and remove old rules only when they are demonstrably unused.
- Keep the UI responsive, keyboard-accessible, and clear about loading, empty, and error states.

## Expo Mobile Conventions

- Keep all mobile-specific screens, components, navigation, services, and configuration inside `mobile/`. The mobile app has its own `package.json`, lockfile, and TypeScript configuration.
- Use NativeWind for Tailwind-style layout and React Native Reusables for reusable UI components, following the approved theme and component patterns. Do not create a parallel ad hoc component library.
- Do not hard-code color values in screens or components. Use semantic design tokens from the shared mobile theme and keep token definitions centralized.
- Do not write ordinary CSS or introduce another styling system for mobile. Use NativeWind and the approved component library; use React Native `StyleSheet` only for platform-specific or dynamic styles that the chosen libraries cannot express, and keep such exceptions small.
- Keep separation of concerns: screens compose UI and coordinate navigation; reusable components own repeatable presentation; hooks or context own shared client state; API services own network access; types define data contracts; theme files own design tokens.
- Follow established project patterns consistently. Use TypeScript types for public parameters and return values, `async`/`await` for asynchronous operations, explicit `Promise<T>` return types for asynchronous service functions, and `return` the intended data or propagate errors. Avoid silent mock-data fallbacks that make failed API calls look successful.
- Use clear, current module imports. Use `import type` for type-only imports when supported and appropriate. Keep dependency versions aligned with the Expo SDK and commit the package manifest and lockfile changes together.
- Never store passwords, access tokens, or document contents in insecure persistent storage. Use platform-appropriate secure storage.
- Agree on the API contract, authentication flow, file transfer behavior, and API base URL configuration before implementing or changing mobile/backend integration.
- Add tests for API client behavior and critical screens as the mobile application develops.

## Documentation and Comments

- Keep `AGENTS.md`, `README.md`, documentation under `docs/`, code comments, and docstrings in English.
- Explain commands and unfamiliar English or code syntax to the developer in Lao when responding to task requests. This does not change the English-only standard for repository documentation and code comments.
- Update directly related documentation when behavior, setup, dependencies, or architecture changes.

## Runtime and Configuration Notes

- `backend/start.sh` runs migrations, collects static files, and starts Gunicorn for a deployed WSGI application.
- The Dockerfile uses Python 3.11, while the README has historically documented Python 3.12+. Treat this as a known mismatch; do not silently change supported versions.
- Check the Compose build configuration and startup path before relying on Docker. Do not claim it works without evidence.
- SQLite is the local fallback, not an automatic substitute for reviewing production database and media-storage requirements.
- Expo can run independently from Django for UI development. A successful Metro start or bundle does not prove that the mobile API works; verify endpoints and authentication separately.

## Validation

- Do not execute validation commands. Give the developer the smallest relevant commands to run and explain their working directory, purpose, and expected result.
- For backend changes, typical developer-run checks are `python manage.py check` and focused Django tests from `backend/`, or equivalent commands inside the backend container.
- For mobile changes, typical developer-run checks are `npx tsc --noEmit`, `npx expo install --check`, and a platform-specific Expo start or export command from `mobile/`.
- For deployment or container changes, ask the developer to validate Compose configuration and startup behavior.
- State clearly which checks are recommendations and which results have been provided by the developer.

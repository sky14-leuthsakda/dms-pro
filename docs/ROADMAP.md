# DMS Pro — Engineering Roadmap

This roadmap sequences work from understanding and stabilizing the existing system through API integration and gradual UI modernization. The repository has separate Django backend, server-rendered web, and Expo mobile areas. A running mobile interface is not yet equivalent to a mobile app integrated with Django.

## Current Architecture and Status

- `backend/`: Django 5.2 application with `accounts`, `documents`, and `signatures` apps.
- `frontend/`: Django templates and vanilla JavaScript. The current UI includes Bootstrap and legacy custom CSS.
- `mobile/`: Expo React Native application written in TypeScript. It has a UI and API client, but the Django project does not yet provide the `/api/v1/` contract expected by the app.
- `docker-compose.yml`: local PostgreSQL and Django development services. Expo/Metro runs on the developer's host for straightforward access from a browser, emulator, or Expo Go.
- Target UI standards: Tailwind CSS + DaisyUI for Django templates and NativeWind + React Native Reusables for Expo. Confirm compatibility and obtain approval before adding or upgrading dependencies.
- API inventory and the boundary between current web AJAX routes and the missing mobile contract are documented in [docs/api/README.md](api/README.md), with the proposed Phase 3 draft in [docs/api/V1_CONTRACT.md](api/V1_CONTRACT.md).
- Space scope, RBAC/security gaps, Django architecture standards, and design tokens are documented in [SPACE_SCOPE.md](SPACE_SCOPE.md), [PERMISSIONS_AND_SECURITY.md](PERMISSIONS_AND_SECURITY.md), [ARCHITECTURE.md](ARCHITECTURE.md), and [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md).
- The approved shared primary color is `#2563EB`; a single canonical token source has not yet been implemented in code (`mobile/src/theme/colors.ts` still contains an outdated `#0F766E` value). The API authentication approach is also still undecided.

## Glossary

- **WSGI**: the interface between a Python web server and a Django application.
- **Gunicorn**: a production web server that runs Django through WSGI; it is not Django or a database.
- **`start.sh`**: the deployment startup script. In this project it applies database migrations, collects static files, and starts Gunicorn.
- **Vanilla JavaScript**: JavaScript used without a frontend framework such as React or Vue.
- **SQLite**: a file-based database that does not require a separate database server. This project falls back to SQLite when `DATABASE_URL` and `DB_NAME` are not configured. Review PostgreSQL and media storage separately for production.
- **Tailwind CSS**: a utility-first CSS framework. It provides styling utilities, not a complete application-specific component library by itself.
- **DaisyUI**: a Tailwind component plugin planned for the Django-template web UI.
- **NativeWind**: Tailwind-style utility classes for React Native.
- **React Native Reusables**: the planned reusable component foundation for the Expo mobile UI.
- **Metro**: the JavaScript bundler and development server used by React Native and Expo.

## Phase 0 — Onboarding and System Familiarity

**Goal:** Developers can start the system and understand the responsibilities of each part.

- Review Python and backend dependencies in `backend/requirements.txt`.
- Start the local application and understand database migrations and the Django development server.
- Trace a request through `backend/core/urls.py` → app `urls.py` → view → service/selector → model → template.
- Learn the main workflows: login/2FA, document management, categories/tags, versions, sharing, signatures, and audit logs.
- Review tests and existing user workflows before changing code.
- For mobile, distinguish Expo UI startup from API connectivity and confirm which API endpoints exist before treating a screen as integrated.

**Exit criteria:** A developer can make a small, tested change and identify its correct layer and test location.

## Phase 1 — Runtime and Configuration Consistency

- Reconcile the supported Python version across README, Dockerfile, and deployment configuration. The Dockerfile currently uses Python 3.11, while the README has historically documented Python 3.12+; do not change either silently.
- Validate the Docker Compose build context, service health checks, migrations, and startup behavior.
- Document local environment variables without committing secrets.
- Verify static files, media files, database configuration, and local/deployment differences.
- Maintain regression coverage for login, uploads, downloads, authorization, and encrypted file handling.

**Exit criteria:** Developers have reproducible setup instructions and know which Python and database configuration is supported in each environment.

## Phase 2 — Define Shared Engineering and UI Standards

- Keep `main` as the integration branch. Mobile developers work on feature branches, push only their branch, and report the branch and completed work. The backend/web maintainer owns Pull Request creation/management, review, and merge decisions.
- Require a concise plan and explicit developer approval before AI agents edit code.
- Keep code comments, docstrings, `AGENTS.md`, `README.md`, and documentation under `docs/` in English.
- Require agents to provide terminal commands for developers to run themselves, including the working directory, command explanation, and expected result.
- Mobile-only contributors install and validate only the `mobile/` project; they do not need Docker, Python, backend, or web dependencies. Mobile-facing UI starts in Lao, and mobile developers report missing API routes rather than inventing backend behavior.
- The backend/web maintainer owns API contract decisions and support. Authentication remains undecided; do not treat client-side expectations or web AJAX as a supported mobile API contract.
- Adopt the target UI stacks after dependency compatibility and migration planning:
  - Django templates: Tailwind CSS + DaisyUI, without migrating the web app to a JavaScript framework.
  - Expo mobile: NativeWind + React Native Reusables.
- Define one shared semantic design-token source for web and mobile, using `#2563EB` as the approved shared primary color. Avoid hard-coded or divergent color values in screens and components.
- Use one approved DMS Pro brand across web and mobile. Plan the web favicon/manifest and mobile app branding together; the mobile unauthenticated entry flow should include a Lao welcome screen and Lao “Get Started” equivalent. Keep this as planned work until its implementation receives a focused approval.
- Use separation of concerns and consistent TypeScript patterns: typed boundaries, `async`/`await`, explicit asynchronous return types, and errors that are not hidden by success-shaped mock fallbacks.

**Exit criteria:** The standards are documented in `AGENTS.md`, and contributors can follow the same branch, review, UI, and code-quality practices.

## Phase 3 — Design and Implement the Mobile API

**Do not treat the current Expo screens as Django-integrated until this phase is complete.**

- Start from the verified current-state inventory in [docs/api/README.md](api/README.md) and reconcile the verified schema/endpoint mismatches listed in [docs/api/V1_CONTRACT.md](api/V1_CONTRACT.md). Do not treat client types or draft specs as live endpoints until implemented and tested.
- Implement centralized `policies.py` RBAC and Space Scope enforcement (Personal, Department, Organization spaces + confidentiality levels) and fix the critical permission gaps in [PERMISSIONS_AND_SECURITY.md](PERMISSIONS_AND_SECURITY.md) before exposing `/api/v1/` endpoints.
- Select and document the API implementation approach (evaluate Django REST Framework), versioning, and base path such as `/api/v1/`.
- Obtain maintainer approval for authentication before specifying protected endpoints, token/session lifecycle, or 2FA behavior. This decision is currently deferred.
- Specify JSON schemas, pagination, validation/error formats, and secure file upload/download behavior.
- Start with authenticated, read-only document list and detail endpoints. Add tests for authentication and authorization.
- Publish an API contract that both Django and Expo developers can review.
- Remove or clearly label mock data fallbacks so network failures are visible during integration and do not look like successful API responses.

**Exit criteria:** The API contract is implemented and tested, and the mobile app can consume it without depending on Django HTML templates or internal model details.

## Phase 4 — Adopt the UI Foundations

- Confirm compatible versions and configuration for Tailwind CSS + DaisyUI in Django templates and NativeWind + React Native Reusables in Expo.
- Review accessibility, platform support, theming, localization, and maintenance before adding dependencies.
- Add the agreed packages and configuration in a dedicated, reviewed change. Keep manifests and lockfiles synchronized.
- Establish one shared semantic token source for color, spacing, and typography, including the approved primary blue `#2563EB`. Keep web and mobile adapters aligned to that source rather than copying token definitions.
- Create the approved simple DMS Pro brand asset and use it consistently for the web favicon/manifest and mobile branding. Add a mobile welcome screen before login with a Lao “Get Started” equivalent; initial mobile-facing copy is Lao-only.
- Create a small representative UI slice in each client and validate it before broad migration.
- Preserve the current server-rendered Django architecture; Tailwind and DaisyUI do not require a React rewrite.

**Exit criteria:** Both clients have documented, working design foundations and examples that follow the same token and component conventions.

## Phase 5 — Migrate the Existing Web UI Gradually

- Inventory existing CSS in `frontend/static/css/modern-dms.css` and classify rules by page/component.
- Prioritize high-use pages and workflows, such as document list, document detail, forms, and navigation.
- Migrate one page or component at a time to Tailwind utilities and DaisyUI components.
- Keep Django templates, vanilla JavaScript interactions, URLs, permissions, and server-rendered behavior intact.
- Verify responsive layout, keyboard access, Lao text, and loading/empty/error states after each slice.
- Remove legacy CSS only after confirming the migrated UI no longer depends on the rules.

**Exit criteria:** Each migrated page preserves its workflow and accessibility, and obsolete CSS is removed only when demonstrably unused.

## Phase 6 — Standardize and Integrate the Expo Mobile App

- Keep navigation, API configuration, screens, reusable components, state, services, types, and theme tokens separated by responsibility.
- Use NativeWind and React Native Reusables for new or refactored UI; avoid ad hoc styling systems and hard-coded colors.
- Store credentials/tokens in platform-appropriate secure storage. Never persist passwords or document contents insecurely.
- Implement vertical slices against the agreed API: sign-in → document list/search → detail → download/preview → upload.
- Add categories/tags, favorites, comments, versions, and signatures only as required by the product/API contract.
- Provide clear loading, empty, offline, and error states. Do not silently substitute mock success when a request fails.
- Test API client behavior and critical screens on supported platforms.

**Exit criteria:** Users can authenticate and complete the agreed document workflows through the versioned API from supported mobile platforms.

## Phase 7 — Test, Stage, and Release

- Test Django, API, web UI, mobile API client, and key workflows together.
- Review authorization, secrets, tokens, backups, database configuration, and media storage before production.
- Release to staging first, gather feedback, and address issues before expanding rollout.
- Update the English README, API contract, and setup/validation guidance whenever workflows change.

**Exit criteria:** A repeatable release process, documented rollback/operational expectations, and passing checks for the agreed release scope.

## Historical Delivery Notes

### Web navigation and responsive layout — 2026-12-01

- Updated the sidebar collapse control to show an icon and label when expanded and the icon alone when collapsed.
- Adjusted the mobile navbar spacing and avatar alignment; on narrow screens the search text is hidden while the search icon remains available.
- Reviewed desktop and mobile layouts at 440px, 375px, and 320px without finding navbar overflow or overlap.

### Dashboard permissions and metrics — 2026-12-02

- Added Manager access to the dashboard, role-based redirects after login/2FA, and dashboard/API authorization for Admin, Superuser, and Manager.
- Added an internal API for refreshing dashboard KPIs, charts, and recent activity without a full page reload.
- Updated the dashboard with Bootstrap cards and Bootstrap Icons, and adjusted monthly metrics to use the Vientiane timezone and exclude deleted documents.

### Dashboard and profile updates — 2026-12-02

- Removed the clock and calendar and arranged the two charts in balanced columns.
- Removed dark-mode controls and styling while retaining Django templates, Bootstrap, and Chart.js.
- Added profile images with image/size validation and a database migration.
- Added the username to the successful-login greeting without changing dashboard permissions.

## Working Effectively with AI Agents

1. Keep each task focused on one outcome and define scope, current behavior, expected behavior, and acceptance criteria.
2. Ask the agent to inspect the relevant code, clarify any open product/architecture questions with the maintainer, and report a concise plan before editing. Approve the plan explicitly at each phase/task.
3. Keep changes limited to the required files and preserve unrelated working-tree changes.
4. Have the developer run the relevant checks from the commands and explanations provided by the agent.
5. Review the diff and manually verify the outcome before starting the next task.

### Example Task

> Inspect the Expo document list and report its current loading, empty, and error behavior. Propose a plan before editing. After approval, update only the affected screen and its focused tests, use the approved NativeWind/React Native Reusables patterns and shared theme tokens, and provide the validation commands for the developer to run.

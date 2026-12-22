# DMS Pro

DMS Pro is an enterprise document management system built with Django. The repository also contains a server-rendered web interface and an Expo React Native mobile application.

## Repository Layout

- `backend/` — Django 5.2 application, database models, services, selectors, and migrations.
- `frontend/` — Django templates, static assets, and the current web UI.
- `mobile/` — Expo React Native application written in TypeScript.
- `docker-compose.yml` — local PostgreSQL and Django development services.

The web application is server-rendered with Django templates and vanilla JavaScript. The mobile app is a separate Expo client. It currently calls `/api/v1/` paths, but the Django backend does not yet provide the complete API contract those screens expect. A running Expo interface therefore does not imply that sign-in or document workflows are connected to Django.

## Features

- Document workflows with draft, review, approved, and archived states.
- Classification levels, categories, tags, favorites, and recycle-bin behavior.
- Document versions, sharing links, and internal comments.
- Dashboard metrics, charts, and recent activity.
- Two-factor authentication, login rate limiting, and audit logs.
- Encrypted document storage and file validation.

## Technology

- **Backend:** Python, Django 5.2, PostgreSQL, SQLite for local fallback.
- **Web:** Django templates, vanilla JavaScript, Bootstrap and existing CSS.
- **Mobile:** Expo, React Native, TypeScript, React Navigation.
- **Planned UI foundations:** Tailwind CSS + DaisyUI for Django templates; NativeWind + React Native Reusables for Expo. These are target standards and must not be assumed to be installed until their dedicated migration work is completed.
- **Document processing:** pypdf, Pillow, qrcode, and related backend dependencies.

## Prerequisites

- Git.
- For backend/web development: Docker Desktop with Docker Compose.
- For mobile-only development: Node.js and npm compatible with the Expo SDK in `mobile/package.json`, plus Expo Go for a physical device or a supported emulator/simulator.

The backend Dockerfile currently uses Python 3.11. The repository has previously documented Python 3.12+ for host development; this mismatch has not been resolved. Use the Docker workflow below for the documented local backend setup until the supported version is reconciled.

## Mobile-Only Team Setup

The repository is shared, so cloning downloads all tracked project files. Mobile developers only need to install and run dependencies for `mobile/`; they do not need Docker, Python, Django, or web dependencies for mobile-only tasks.

From the folder where you want the checkout:

```powershell
git clone https://github.com/sky14-leuthsakda/dms-pro.git
Set-Location dms-pro\mobile
npm ci
npx tsc --noEmit
npm start
```

`npm ci` installs the versions recorded in the mobile lockfile; `npx tsc --noEmit` checks TypeScript without writing build output; `npm start` starts Expo/Metro. If you cloned into a folder with a different name, use that folder name in `Set-Location`. The mobile developer should push only a feature branch and report the branch, completed work, and check results to the backend/web maintainer; see [AGENTS.md](AGENTS.md).

The app can run as a client UI independently of Django, but its `/api/v1/` calls are not currently backed by Django endpoints. See the [API status and inventory](docs/api/README.md) before treating a workflow as integrated.

## Run the Django Backend and Web Application

From the repository root, copy the example local environment file:

```powershell
Copy-Item backend\.env.docker.example backend\.env.docker
```

Edit `backend/.env.docker` and replace placeholder values with local development values. Do not commit this file or use its placeholder keys in production.

Start PostgreSQL and Django from the repository root:

```powershell
docker compose --env-file backend/.env.docker up --build
```

The Django web application is available at `http://localhost:8000/`. Interactive Swagger API docs (`/api/v1/docs/`) and Redoc (`/api/v1/redoc/`) are available when `DEBUG=True`. To populate sample departments, role accounts (`admin`, `ceo`, `manager`, `editor`, `user`), templates, documents, and signature requests for local development or mobile testing:

```powershell
docker compose --env-file backend/.env.docker exec backend python manage.py seed_demo
```

Compose waits for PostgreSQL to become healthy and applies migrations before starting the Django development server. Keep this terminal open while using the backend. Press `Ctrl+C` to stop the foreground services.

## Run the Expo Mobile Application

Use a second terminal. The backend can remain in Docker, while Expo/Metro runs on the host:

```powershell
Set-Location mobile
npm ci
npm start
```

`npm ci` installs the exact dependency versions recorded in `package-lock.json`. Run it after a fresh checkout or when the mobile lockfile changes. `npm start` starts Expo's Metro development server and displays a QR code and interactive shortcuts.

Platform options:

| Target | Command / action | Notes |
| --- | --- | --- |
| Web | `npm run web`, or press `w` in the Expo terminal | Opens the web client in a browser. |
| Android emulator | `npm run android`, or press `a` in the Expo terminal | Start an Android emulator first. |
| Physical Android device | Run `npm start` and scan the QR code using Expo Go | Keep the phone and development computer on a reachable network. |
| iOS Simulator | `npm run ios`, or press `i` in the Expo terminal | The iOS Simulator and Xcode require macOS. |
| Physical iPhone | Run `npm start` and open the project in Expo Go | The development computer and phone must be able to reach each other. |

`npm start` starts a development server; it does not create an installable APK or App Store build. Native release builds require a separate build workflow.

### Configure the Mobile API URL

The mobile app reads `EXPO_PUBLIC_API_URL` when it is set. Copy the example file and set a URL reachable from the selected target:

```powershell
Copy-Item .env.example .env.local
```

Examples:

- Android emulator: `http://10.0.2.2:8000/api/v1`
- Physical device: `http://<computer-LAN-IP>:8000/api/v1`
- Web or iOS Simulator: `http://localhost:8000/api/v1`

For a physical device, add the development computer's LAN IP to `ALLOWED_HOSTS` in `backend/.env.docker`, allow port `8000` through the local firewall, and make sure both devices are on a network that permits device-to-device access.

**API status:** The Django project does not currently expose the `/api/v1/` routes used by the mobile client. Some screens may display local sample data when a request fails, but login and real document operations require the API contract and endpoints to be implemented. Do not interpret sample UI data as a successful backend response.

## Validation Commands

Run these commands yourself from the indicated directory:

```powershell
# From mobile/
npx tsc --noEmit
npx expo install --check
```

The first command checks TypeScript types without generating output. The second checks that installed package versions match the Expo SDK expectations. Backend checks can be run in the running Compose service from the repository root:

```powershell
docker compose --env-file backend/.env.docker exec backend python manage.py check
```

These are developer-run checks; command results should be reviewed before reporting a change as validated.

## Team Workflow

- Use `main` as the shared integration branch.
- Mobile developers create a feature branch from the latest `origin/main`, commit and push only that branch, then report the branch name and completed work to the backend/web maintainer.
- The backend/web maintainer owns creating or managing Pull Requests, reviewing them, and merging approved changes into `main`. Mobile developers must not push to `main` or merge their own work.
- Include scope, affected area, validation results, and API/configuration dependencies in a Pull Request. Add screenshots or recordings for visible UI changes when practical.
- Keep `mobile/package.json` and `mobile/package-lock.json` synchronized.

## UI and Code Standards

- New web UI work is planned to use Tailwind CSS + DaisyUI while retaining Django templates; do not convert the web application to React or another frontend framework without approval.
- New mobile UI work is planned to use NativeWind + React Native Reusables.
- Use centralized semantic theme tokens rather than hard-coded color values. The approved shared primary color is `#2563EB`; a shared token source is planned. Migrate existing web CSS incrementally according to [docs/ROADMAP.md](docs/ROADMAP.md); do not remove legacy styles in a broad, unverified rewrite.
- Keep screens, shared components, navigation, state, API services, types, and theme responsibilities separated.
- Write code comments, docstrings, and repository documentation in English. Product-facing text may follow the product's localization.

See [AGENTS.md](AGENTS.md) for contributor and AI-agent rules, [docs/README.md](docs/README.md) for the documentation index, and [docs/ROADMAP.md](docs/ROADMAP.md) for planned work and migration phases.

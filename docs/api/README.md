# API Status and Inventory

## Status

The Django project exposes a versioned REST API under `/api/v1/` in `backend/api/` using Django REST Framework and SimpleJWT (`Bearer` tokens), alongside the existing web routes (`accounts`, `documents`, `signatures`) that serve Django HTML and web session AJAX.

Phase 2 hardening and rich mobile endpoints are now implemented and documented in [V1_CONTRACT.md](V1_CONTRACT.md):
- Global DRF rate limiting (`AnonRateThrottle`, `UserRateThrottle`, `ScopedRateThrottle`), single-use 2FA handoff tokens, fail-fast production configuration validation, magic-byte + Pillow image upload verification, sanitized `Content-Disposition` headers, and trusted-proxy IP resolution.
- Simultaneous Username or case-insensitive Email login, unique email enforcement, `avatarUrl` exposure, and account self-service endpoints (`/api/v1/auth/me/`, `/api/v1/auth/me/avatar/`, `/api/v1/auth/change-password/`, `/api/v1/auth/password-reset/`, `/api/v1/auth/2fa/setup/`, `/api/v1/auth/2fa/disable/`).
- Rich mobile home dashboard summary (`/api/v1/dashboard/summary/`), historical document version downloads (`/api/v1/documents/{id}/versions/{version_id}/file/`), and stamped PDF certificate downloads (`/api/v1/signatures/certificates/{certificateId}/pdf/`).
- Reusable personal signatures (`/api/v1/signatures/personal/`) and CEO/Admin-managed department and company stamps (`/api/v1/signatures/stamps/`) integrated into document signing and PDF certificate generation.

The authoritative `/api/v1/` endpoint specification and mobile client alignment notes are documented in [V1_CONTRACT.md](V1_CONTRACT.md). Do **not** infer API payloads from Django HTML views or unaligned TypeScript interfaces in `mobile/src/`—keep `mobile/src/types/` and `mobile/src/services/api/` synchronized with [V1_CONTRACT.md](V1_CONTRACT.md).

## Existing Web JSON/AJAX Endpoints

These are existing web/session-oriented routes, not a versioned mobile API. Session authentication and CSRF behavior remain in effect where applicable.

| Route | Method / request | Response and access behavior | Intended use |
| --- | --- | --- | --- |
| `/login/` | `POST` form fields `username`, `password`; the view returns JSON only when the `X-Requested-With: XMLHttpRequest` header is `XMLHttpRequest` | AJAX success returns `{"redirect_url": "..."}`. A 2FA-enabled account points to `/2fa/verify/`; other success redirects to the user's landing page. Invalid credentials return `credential_error` and `attempts_remaining` with status `400`; lockout returns `error` with status `429`. Non-AJAX requests use the HTML login flow. | Web login enhancement; not mobile token authentication. |
| `/api/dashboard/metrics/` | `GET` in the web dashboard; session-authenticated, with dashboard role authorization | Returns dashboard metrics including document/user/category/tag totals, storage and upload metrics, chart labels/data, recent documents, and recent logs. Unauthenticated requests return `401`; users without dashboard permission receive `403`. The response is `Cache-Control: no-store`. | Web dashboard refresh. |
| `/api/quick-search/?q=<query>` | `GET`; requires a logged-in Django session | Returns `{"documents": [...], "categories": [...]}`. Document entries contain `id`, `title`, `category`, `file_icon`, `size`, and `url`; category entries contain `id`, `name`, `icon`, `color`, and `url`. | Web command-palette search. |
| `/favorite/<document-id>/` | `POST`; requires a logged-in session and CSRF protection; no form fields are read | Success returns `status`, `favorited`, `total_favorites`, and `message`. A missing document returns `{"status":"error","message":"Document not found"}` with status `404`. | Web document favorite action. |
| `/signatures/save-profile-signature/` | `POST` form fields `signature_data` (required) and `title` (optional); requires a logged-in session and CSRF protection | Success returns `status`, `message`, and saved `title`. Missing signature data returns `status` and `message` with status `400`. | Web profile-signature helper. |

Other routes in the Django URL configurations primarily render HTML or perform web form actions. Their existence does not make them JSON API endpoints.

## Contract and Ownership

The backend/web maintainer owns the mobile API contract and its documentation. See [V1_CONTRACT.md](V1_CONTRACT.md) for the authoritative `/api/v1/` contract, request/response schemas, throttling limits, RBAC/Space Scope rules, and client alignment notes.

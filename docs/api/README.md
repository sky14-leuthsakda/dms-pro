# API Status and Inventory

## Status

The Django project now exposes a versioned REST API under `/api/v1/` in `backend/api/` using Django REST Framework and SimpleJWT (`Bearer` tokens), alongside the existing web routes (`accounts`, `documents`, `signatures`) that serve Django HTML and web session AJAX.

The authoritative `/api/v1/` endpoint specification and remaining mobile client type alignment notes are documented in [V1_CONTRACT.md](V1_CONTRACT.md). Do **not** infer API payloads from Django HTML views or unaligned TypeScript interfaces in `mobile/src/`—keep `mobile/src/types/` and `mobile/src/services/api/` synchronized with [V1_CONTRACT.md](V1_CONTRACT.md).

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

## Mobile Client Expectations (Not Implemented as a Contract)

The client combines these relative paths with its `/api/v1` base URL. They are listed to make the integration gap visible; route names, authentication, request schemas, and response schemas must be confirmed by the backend/web maintainer before implementation.

| Mobile service operation | Client path | Current client request/response expectation |
| --- | --- | --- |
| Login | `POST /auth/login/` | Sends JSON `username` and `password`; expects the client `LoginResponse` type. |
| Verify 2FA | `POST /auth/2fa/verify/` | Sends JSON `tempToken` and `code`; expects `LoginResponse`. |
| Current user | `GET /auth/me/` | Expects the client `User` type. |
| Logout | `POST /auth/logout/` | Expects no response data. |
| List documents | `GET /documents/` | May send `search`, `category`, and `page`; expects `PaginatedDocuments` containing `count`, `results`, `next`, and `previous`. |
| Document detail | `GET /documents/{id}/` | Expects the client `DocumentItem` type. |
| Categories | `GET /documents/categories/` | Expects `DocumentCategory[]`. |
| Upload | `POST /documents/upload/` | Sends multipart form data; expects `DocumentItem`. |
| Pending signatures | `GET /signatures/pending/` | Expects `SignatureRequest[]`. |
| Sign document | `POST /signatures/{requestId}/sign/` | Sends JSON `signature` containing a base64 string; expects `{"success": boolean}`. |

These expectations come from `mobile/src/services/api/` and `mobile/src/types/`; they must not be copied into an authoritative API specification without maintainer approval and backend implementation. Some similarly named Django routes serve HTML at the site root, not JSON at `/api/v1/...`.

## Contract and Ownership

The backend/web maintainer owns the mobile API contract and its documentation. Before implementation, agree on:

- Authentication, session/token lifecycle, 2FA, and authorization rules.
- Versioned routes, HTTP methods, request/response schemas, pagination, and standard errors.
- File upload/download behavior and document confidentiality requirements.
- API base URL configuration and how each supported mobile target reaches the development server.

After those decisions are approved, promote and finalize the contract in [V1_CONTRACT.md](V1_CONTRACT.md) (including field definitions and examples) and keep it synchronized with focused Django API tests and the mobile client. Until then, report missing endpoints explicitly; do not infer payloads from Django models, web templates, or unapproved client interfaces.

See [V1_CONTRACT.md](V1_CONTRACT.md) for the draft Phase 3 mobile API proposal and the verified list of mismatches between `mobile/src/` and `backend/`.

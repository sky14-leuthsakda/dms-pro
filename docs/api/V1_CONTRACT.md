# DMS Pro — Mobile API `/api/v1/` Contract

> **Status:** **Implemented in `backend/api/` (Django REST Framework + SimpleJWT).**  
> All endpoints below enforce centralized Space Scope (`policies.py`), RBAC, server-side pagination/validation, rate limiting, and `AuditLog` tracking.

---

## 1. Base URL, Authentication, Rate Limiting & Envelopes

- **Base Path:** `/api/v1/`
- **Authentication:** `Authorization: Bearer <accessToken>` (JWT via `djangorestframework-simplejwt`).
  - Access Token TTL: `30 minutes`; Refresh Token TTL: `7 days` (`ROTATE_REFRESH_TOKENS=True`, `BLACKLIST_AFTER_ROTATION=True`).
  - Login supports **Username** or **case-insensitive Email** (`POST /api/v1/auth/login/`). Non-empty user email addresses are strictly unique across accounts.
- **Rate Limiting (DRF Throttling):**
  - `anon`: `60/minute`
  - `user`: `300/minute`
  - `auth` scope (`login`, `2fa/verify`): `20/minute`
  - `password_reset` scope (`password-reset`, `password-reset/confirm`): `10/minute`
  - Exceeding any rate limit or account brute-force threshold returns HTTP `429 Too Many Requests`.
- **Standard Pagination Envelope (`GET` list endpoints):**
  ```json
  {
    "count": 42,
    "next": "http://localhost:8000/api/v1/documents/?page=2",
    "previous": null,
    "results": []
  }
  ```
- **Standard Error Envelope:**
  ```json
  {
    "error": {
      "code": "permission_denied",
      "message": "Human-readable message",
      "details": {}
    }
  }
  ```
  Common error codes: `invalid_credentials`, `account_locked` (`429`), `temp_token_expired` (`401`), `invalid_temp_token` (`401`), `temp_token_used` (`401`), `2fa_not_enabled` (`400`), `invalid_2fa_code` (`400`), `invalid_password` (`400`), `invalid_token` (`401`), `validation_error` / `invalid` (`400`), `permission_denied` (`403`), `not_found` (`404`), `throttled` (`429`), `missing_signature` (`400`), `invalid_personal_signature` (`400`), `invalid_stamp` (`400`), `stamp_department_mismatch` (`400`).

---

## 2. Mobile Client Alignment Notes (`mobile/src/` Updates Needed)

When updating the Expo mobile client to consume `/api/v1/`, align these client TypeScript expectations to the authoritative backend schema:

1. **2FA Login Handoff (`AuthContext.tsx`):**
   - `POST /api/v1/auth/login/` returns `{"require2fa": true, "tempToken": "...", "user": null, "tokens": null}` when 2FA is active. Only save `tokens.accessToken` when `require2fa === false` (or after `POST /api/v1/auth/2fa/verify/`).
   - `tempToken` is **single-use** (`jti` invalidated upon successful TOTP verification) with a 5-minute TTL.
2. **Document Status Values:**
   - Backend uses `'draft' | 'review' | 'approved' | 'archived'` (plus `statusDisplay` localized label from Django). Update `DocumentItem.status` in `mobile/src/types/document.ts`.
3. **Paginated Lists:**
   - `GET /api/v1/signatures/pending/`, `GET /api/v1/signatures/sent/`, `GET /api/v1/templates/`, `GET /api/v1/signatures/personal/`, and `GET /api/v1/signatures/stamps/` return the standard `{count, next, previous, results}` pagination envelope (not raw arrays).
4. **Signature Request Status:**
   - Backend uses `'pending' | 'signed' | 'declined'` (plus `statusDisplay`).
5. **User Profile `avatarUrl`:**
   - `user.avatarUrl` is either an absolute URL pointing to `/api/v1/auth/me/avatar/` (requiring the `Bearer` header) or `null`.

---

## 3. Implemented Endpoints Inventory

### A. System, Authentication & Account Self-Service

#### User Profile Schema (`UserProfileSerializer`)
```json
{
  "id": 12,
  "username": "alice_fin",
  "email": "alice@example.com",
  "firstName": "Alice",
  "lastName": "Lao",
  "fullName": "Alice Lao",
  "department": "Finance",
  "role": "user",
  "is2faEnabled": false,
  "avatarUrl": "http://localhost:8000/api/v1/auth/me/avatar/"
}
```

| Method & Path | Auth / Scope | Request Body | Response / Behavior |
| --- | --- | --- | --- |
| `GET /api/v1/health/` | Public (`anon`) | — | `{"status": "ok", "version": "v1"}` |
| `POST /api/v1/auth/login/` | Public (`auth`) | `{"username": "...", "password": "..."}` or `{"email": "...", "password": "..."}` | Authenticates by username or case-insensitive email. Returns `{"require2fa": false, "user": {...}, "tokens": {"accessToken", "refreshToken"}}` or `{"require2fa": true, "tempToken": "...", "user": null, "tokens": null}`. Returns `401` on bad credentials (with `attemptsRemaining`) and `429` on account lockout. |
| `POST /api/v1/auth/2fa/verify/` | Public (`auth`) | `{"tempToken", "code"}` | Validates single-use `tempToken` and 6-digit TOTP. Consumes `tempToken` on success (`401` `temp_token_used` on replay). Returns `{"require2fa": false, "user": {...}, "tokens": {...}}` (`429` after 5 failed TOTP attempts). |
| `POST /api/v1/auth/refresh/` | Public (`anon`) | `{"refreshToken"}` | `{"accessToken", "refreshToken"}` (`401` if invalid/blacklisted). |
| `POST /api/v1/auth/logout/` | Bearer | `{"refreshToken"}` *(optional)* | `{"success": true}` (blacklists refresh token + logs `logout`). |
| `GET /api/v1/auth/me/` | Bearer | — | Returns `UserProfileSerializer` (`200`). |
| `PATCH /api/v1/auth/me/` | Bearer | Optional `{"firstName", "lastName", "email"}` | Updates profile fields only (`role`, `is_staff`, `department` cannot be modified). Enforces case-insensitive email uniqueness (`400` on duplicate). Returns updated `UserProfileSerializer` (`200`). |
| `GET /api/v1/auth/me/avatar/` | Bearer | — | Streams authenticated user's avatar with `Cache-Control: private, no-store` and sanitized inline `Content-Disposition`. Returns `404` if not set. |
| `POST /api/v1/auth/me/avatar/` | Bearer | `multipart/form-data`: `avatar` (PNG/JPEG/WEBP <= 5 MB) | Validates magic bytes + `PIL.Image.verify()`, replaces previous avatar file, logs `edit`, returns updated `UserProfileSerializer` (`200`, `400` on invalid/disguised file). |
| `POST /api/v1/auth/change-password/` | Bearer | `{"currentPassword", "newPassword", "confirmPassword"?}` | Verifies `currentPassword`, checks optional `confirmPassword` match and Django password validators, updates password, logs `edit`, returns `{"success": true, "message": "..."}`. |
| `POST /api/v1/auth/password-reset/` | Public (`password_reset`) | `{"email"}` | Dispatches reset email containing `uid`, `token`, and `{SITE_URL}/reset-password?uid=...&token=...` when matching active user exists. Always returns `200` `{"success": true, "message": "..."}` to prevent email enumeration. |
| `POST /api/v1/auth/password-reset/confirm/` | Public (`password_reset`) | `{"uid", "token", "newPassword", "confirmPassword"?}` | Validates base64 `uid`, token, optional `confirmPassword` match, and password strength. Resets password, clears lockout, logs `edit`, returns `200` `{"success": true, "message": "..."}` (`400` on invalid/expired token). |
| `GET /api/v1/auth/2fa/setup/` | Bearer | — | If enabled: `{"isEnabled": true, "secretKey": null, "otpauthUri": null, "qrCodeBase64": null}`. If not enabled: initializes secret and returns `{"isEnabled": false, "secretKey", "otpauthUri", "qrCodeBase64"}`. |
| `POST /api/v1/auth/2fa/setup/` | Bearer | `{"code"}` | Verifies 6-digit TOTP against setup secret (`400` `invalid_2fa_code` if wrong), enables 2FA, logs `edit`, returns `{"isEnabled": true, "success": true}`. |
| `POST /api/v1/auth/2fa/disable/` | Bearer | `{"password", "code"?}` | Verifies current password (and optional TOTP code), disables 2FA, logs `edit`, returns `{"isEnabled": false, "success": true}` (`400` if 2FA inactive or credentials invalid). |

### B. Dashboard Summary, Documents, Versions & Templates

#### Dashboard Summary (`GET /api/v1/dashboard/summary/`)
- **Auth:** Bearer (`IsAuthenticated`)
- **Scoping:** Strictly scoped to the authenticated user via `policies.scope_documents_for_user`, `policies.scope_templates_for_user`, `assigned_to=user`, and `recipient=user`.
- **Response (`200`):**
  ```json
  {
    "user": { "...UserProfileSerializer..." },
    "counts": {
      "accessibleDocuments": 12,
      "personalDocuments": 4,
      "departmentDocuments": 7,
      "publicDocuments": 3,
      "pendingSignatures": 2,
      "sentSignatureRequests": 1,
      "unreadNotifications": 5,
      "templatesCount": 6
    },
    "recentDocuments": [],
    "pendingSignatureRequests": [],
    "recentNotifications": []
  }
  ```
  - `recentDocuments`: up to 5 permitted documents ordered by `-updated_at` (`DocumentSummarySerializer`).
  - `pendingSignatureRequests`: up to 5 pending `SignatureRequest` items assigned to the user (`SignatureRequestSerializer`).
  - `recentNotifications`: up to 5 recent notifications for the user (`NotificationSerializer`).

| Method & Path | Auth | Query / Body | Behavior |
| --- | --- | --- | --- |
| `GET /api/v1/documents/` | Bearer | `?search=&category=&status=&confidentiality=&tag=&file_type=&sort=&tab=&space=&page=&page_size=` | Paginated documents strictly scoped by `policies.scope_documents_for_user`. `space` supports `personal`, `department`, `public`. `isFavorite` and `requiresSignature` are bulk-computed over the paginated page. |
| `POST /api/v1/documents/upload/` | Bearer | `multipart/form-data`: `title`, `file`, optional `description`, `category`, `status`, `confidentiality`, `tags` | Validates size (<= 10 MB), extension, magic bytes, and `PIL.Image.verify()` (for PNG/JPEG); encrypts with Fernet; extracts PDF text; assigns user department; logs `upload`. |
| `GET /api/v1/documents/{id}/` | Bearer | — | Document detail with `versions`, `comments`, `canEdit`, `canDelete`, `canShare`, `isFavorite`, `requiresSignature`. |
| `PATCH /api/v1/documents/{id}/` | Bearer | `title`, `description`, `category`, `status`, `confidentiality`, `tags`, optional `file` + `versionNote` | Requires `can_edit_document`; snapshots previous file as `DocumentVersion`, logs `edit`. |
| `DELETE /api/v1/documents/{id}/` | Bearer | — | Soft-deletes document to trash (`can_edit_document`), logs `delete`. |
| `GET /api/v1/documents/{id}/file/` | Bearer | `?download=0\|1` | Decrypts and streams binary content (`Cache-Control: private, no-store`, sanitized `Content-Disposition`), logs `preview` or `download`. |
| `GET /api/v1/documents/{id}/versions/{version_id}/file/` | Bearer | `?download=0\|1` | Enforces `policies.can_view_document` (`404` if outside Space Scope or version missing), decrypts `DocumentVersion`, logs `preview` (`download=0`) or `download` (`download=1`), returns binary with sanitized `Content-Disposition` and `Cache-Control: private, no-store`. |
| `GET /api/v1/documents/categories/` | Bearer | — | Categories with user-scoped `docCount`. |
| `GET /api/v1/documents/tags/` | Bearer | — | Tags with user-scoped `docCount`. |
| `POST /api/v1/documents/{id}/favorite/` | Bearer | — | Toggles bookmark -> `{"favorited": bool, "totalFavorites": int}`. |
| `POST /api/v1/documents/{id}/comments/` | Bearer | `{"comment"}` | Adds comment (`201`) + logs `comment`. |
| `DELETE /api/v1/documents/comments/{comment_id}/` | Bearer | — | Deletes own comment (or Admin). |
| `POST /api/v1/documents/{id}/share/` | Bearer | `{"allowDownload": bool, "expiresInDays": int\|null}` | Requires `can_share_document` (blocks `restricted` for non-admin), logs `share`. |
| `GET /api/v1/documents/trash/` | Bearer | `?page=` | Paginated soft-deleted documents visible to user. |
| `POST /api/v1/documents/{id}/restore/` | Bearer | — | Restores from trash (`can_edit_document`), logs `restore`. |
| `GET /api/v1/templates/` | Bearer | `?category=&search=&page=` | Paginated active Org & user-Department templates. |
| `GET /api/v1/templates/{id}/download/` | Bearer | — | Decrypts and downloads template file with sanitized `Content-Disposition` + logs `download`. |

### C. Digital Signatures, Personal Signatures & Organization Stamps

#### Personal Signatures (`/api/v1/signatures/personal/`)
- **Ownership:** Strictly scoped to `user=request.user`. Accessing another user's personal signature returns `404`.
- **Upload Validation:** PNG/JPEG/WEBP <= 5 MB validated via magic bytes + `PIL.Image.verify()`, stored encrypted via `EncryptedFileSystemStorage`.
- **Schema (`PersonalSignatureSerializer`):**
  ```json
  {
    "id": 3,
    "name": "Executive Signature",
    "title": "Chief Executive Officer",
    "isDefault": true,
    "imageUrl": "http://localhost:8000/api/v1/signatures/personal/3/image/",
    "createdAt": "2026-12-21T15:00:00Z",
    "updatedAt": "2026-12-21T15:00:00Z"
  }
  ```

#### Department & Company Stamps (`/api/v1/signatures/stamps/`)
- **RBAC:** Strictly restricted to `CEO` (Executive) and `Admin` roles (`403` `permission_denied` for `Employee`, `Editor`, and `Manager`).
- **Constraints:** `stampType='company'` requires `department=null`; `stampType='department'` requires a valid `department` ID. When signing a department-scoped document with a `department` stamp, `stamp.department` must match `document.department` (`400` `stamp_department_mismatch` otherwise).
- **Schema (`OrganizationStampSerializer`):**
  ```json
  {
    "id": 5,
    "name": "Finance Official Seal",
    "stampType": "department",
    "stampTypeDisplay": "ຕາຈຳພະແນກ (Department Stamp)",
    "department": 2,
    "departmentName": "Finance",
    "isActive": true,
    "imageUrl": "http://localhost:8000/api/v1/signatures/stamps/5/image/",
    "createdAt": "2026-12-21T15:00:00Z",
    "updatedAt": "2026-12-21T15:00:00Z"
  }
  ```

| Method & Path | Auth / RBAC | Request / Query | Behavior |
| --- | --- | --- | --- |
| `GET /api/v1/signatures/pending/` | Bearer | `?page=` | Paginated pending `SignatureRequest` inbox for current user. |
| `GET /api/v1/signatures/sent/` | Bearer | `?page=` | Paginated `SignatureRequest` items sent by current user. |
| `GET /api/v1/signatures/signers/` | Bearer | — | Active colleagues (`id`, `username`, `fullName`, `role`, `department`) for request assignment. |
| `POST /api/v1/documents/{id}/signature-requests/` | Bearer | `{"assignedTo": userId, "message": "..."}` | Creates `SignatureRequest` (`201`) on viewable document and triggers SSE + email notification. |
| `POST /api/v1/signatures/{requestId}/sign/` | Bearer | `{"signature"?, "useSaved"?, "personalSignatureId"?, "stampId"?, "signerTitle"?, "signatureType"?, "notes"?}` | Verifies assignee + pending state. Requires a valid signature (`signature`, `useSaved`, or owned `personalSignatureId`) even when `stampId` is supplied (`400` `missing_signature`). `stampId` is restricted to `CEO`/`Admin` (`403`) and enforces department match for department stamps (`400` `stamp_department_mismatch`). Returns `{"success": true, "signature": DocumentSignatureSerializer}`. |
| `POST /api/v1/signatures/{requestId}/decline/` | Bearer | `{"reason": "..."}` | Declines pending assigned request, logs `decline`, notifies requester. |
| `GET / PUT /api/v1/signatures/saved/` | Bearer | `{"signatureDataUrl", "title"}` *(on PUT)* | Fetch or update legacy 1-click saved profile signature. |
| `GET /api/v1/signatures/personal/` | Bearer | `?page=` | Paginated list of the current user's personal signatures. |
| `POST /api/v1/signatures/personal/` | Bearer | Multipart (`name`, `title`?, `isDefault`?, `image`) or JSON (`name`, `title`?, `isDefault`?, `signatureDataUrl`) | Creates personal signature (`201`). Clears sibling `isDefault` flags when `isDefault=true`. |
| `GET / PATCH / DELETE /api/v1/signatures/personal/{pk}/` | Bearer (Owner) | Partial fields on `PATCH` | Retrieve, update (cleans up replaced image), or delete owned personal signature (`404` for non-owners). |
| `GET /api/v1/signatures/personal/{pk}/image/` | Bearer (Owner) | — | Decrypts and streams personal signature image (`Cache-Control: private, no-store`). |
| `GET /api/v1/signatures/stamps/` | Bearer (`CEO` / `Admin`) | `?stamp_type=&department=&active=1\|0&page=` | Paginated list of organization stamps (`403` for non-privileged roles). |
| `POST /api/v1/signatures/stamps/preview/` | Bearer (`CEO` / `Admin`) | `multipart/form-data`: `image` | Validates and strips paper background + clips to circular RGBA PNG in memory (`200` `{"previewDataUrl", "width", "height"}`) without persisting to DB/storage (`400` on blank/invalid image, `403` for non-privileged roles). |
| `POST /api/v1/signatures/stamps/` | Bearer (`CEO` / `Admin`) | `multipart/form-data`: `name`, `stampType` (`department`\|`company`), `department`?, `isActive`?, `image` | Creates department/company stamp (`201`, automatically extracts circular transparent PNG, `400` on invalid image or type/department mismatch, `403` for non-privileged roles). |
| `GET / PATCH / DELETE /api/v1/signatures/stamps/{pk}/` | Bearer (`CEO` / `Admin`) | Partial fields on `PATCH` | Retrieve, update (cleans up replaced image), or delete stamp (`403` for non-privileged roles). |
| `GET /api/v1/signatures/stamps/{pk}/image/` | Bearer (`CEO` / `Admin`) | — | Decrypts and streams stamp image (`Cache-Control: private, no-store`, `403` for non-privileged roles). |
| `GET /api/v1/signatures/certificates/{certificateId}/` | Bearer (Space Scope) | — | Verifies SHA-256 document integrity (`isDocumentIntact`) and includes `personalSignatureId`, `stampId`, `stampName`, `stampType`. |
| `GET /api/v1/signatures/certificates/{certificateId}/pdf/` | Bearer (Space Scope) | `?download=1\|0` *(default `1`)* | Enforces `policies.can_view_document` (`404` if unauthorized), generates stamped PDF containing source document (PDF/image) + Certificate of Digital Signature page with signature, QR code, and non-overlapping `OFFICIAL STAMP` block, logs `download`, returns `application/pdf` with sanitized `Content-Disposition` and `Cache-Control: private, no-store`. |

### D. Notifications (SSE) & Audit Logs
| Method & Path | Auth | Request / Query | Behavior |
| --- | --- | --- | --- |
| `GET /api/v1/notifications/` | Bearer | `?unread=0\|1&page=` | Paginated notification inbox plus `unreadCount`. |
| `GET /api/v1/notifications/stream/` | Bearer | Header `Last-Event-ID` or `?lastEventId=&once=1` | Real-time SSE (`text/event-stream`) emitting `connected` and `notification` events. |
| `POST /api/v1/notifications/{id}/read/` | Bearer | — | Marks notification as read and returns updated `unreadCount`. |
| `POST /api/v1/notifications/read-all/` | Bearer | — | Marks all user unread notifications as read. |
| `GET /api/v1/audit-logs/` | Admin / Manager / CEO | `?action=&user=&document=&search=&page=` | Paginated enterprise audit trail (`403` for standard employees). |

### E. Interactive API Documentation (Development Mode Only)
When `DEBUG=True`, OpenAPI 3 documentation is available in the browser without exposing production schema metadata when `DEBUG=False` (`404`):
- `GET /api/v1/docs/` — Interactive Swagger UI (supports Bearer JWT `Authorize`).
- `GET /api/v1/redoc/` — Redoc reference documentation.
- `GET /api/v1/schema/` — OpenAPI 3 schema (`JSON`/`YAML`).

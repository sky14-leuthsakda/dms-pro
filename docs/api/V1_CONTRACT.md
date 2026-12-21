# DMS Pro — Mobile API `/api/v1/` Contract

> **Status:** **Implemented in `backend/api/` (Django REST Framework + SimpleJWT).**  
> All endpoints below enforce centralized Space Scope (`policies.py`), RBAC, server-side pagination/validation, and `AuditLog` tracking.

---

## 1. Base URL, Authentication, & Envelopes

- **Base Path:** `/api/v1/`
- **Authentication:** `Authorization: Bearer <accessToken>` (JWT via `djangorestframework-simplejwt`).
  - Access Token TTL: `30 minutes`; Refresh Token TTL: `7 days` (`ROTATE_REFRESH_TOKENS=True`, `BLACKLIST_AFTER_ROTATION=True`).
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

---

## 2. Mobile Client Alignment Notes (`mobile/src/` Updates Needed)

When updating the Expo mobile client to consume `/api/v1/`, align these client TypeScript expectations to the authoritative backend schema:

1. **2FA Login Handoff (`AuthContext.tsx`):**
   - `POST /api/v1/auth/login/` returns `{"require2fa": true, "tempToken": "...", "user": null, "tokens": null}` when 2FA is active. Only save `tokens.accessToken` when `require2fa === false` (or after `POST /api/v1/auth/2fa/verify/`).
2. **Document Status Values:**
   - Backend uses `'draft' | 'review' | 'approved' | 'archived'` (plus `statusDisplay` localized label from Django). Update `DocumentItem.status` in `mobile/src/types/document.ts`.
3. **Paginated Signatures & Templates:**
   - `GET /api/v1/signatures/pending/`, `GET /api/v1/signatures/sent/`, and `GET /api/v1/templates/` return the standard `{count, next, previous, results}` pagination envelope (not raw arrays).
4. **Signature Request Status:**
   - Backend uses `'pending' | 'signed' | 'declined'` (plus `statusDisplay`).

---

## 3. Implemented Endpoints Inventory

### A. System & Authentication
| Method & Path | Auth | Request Body | Response |
| --- | --- | --- | --- |
| `GET /api/v1/health/` | Public | — | `{"status": "ok", "version": "v1"}` |
| `POST /api/v1/auth/login/` | Public | `{"username", "password"}` | `{"require2fa": false, "user": {...}, "tokens": {"accessToken", "refreshToken"}}` or `{"require2fa": true, "tempToken": "..."}` (`429` on brute-force lockout) |
| `POST /api/v1/auth/2fa/verify/` | Public | `{"tempToken", "code"}` | `{"require2fa": false, "user": {...}, "tokens": {...}}` (`429` after 5 failed TOTP attempts) |
| `POST /api/v1/auth/refresh/` | Public | `{"refreshToken"}` | `{"accessToken", "refreshToken"}` |
| `POST /api/v1/auth/logout/` | Bearer | `{"refreshToken"}` *(optional)* | `{"success": true}` (blacklists refresh token + logs `logout`) |
| `GET /api/v1/auth/me/` | Bearer | — | `{"id", "username", "email", "firstName", "lastName", "fullName", "department", "role", "is2faEnabled"}` |

### B. Documents, Categories, Tags, Trash & Templates
| Method & Path | Auth | Query / Body | Behavior |
| --- | --- | --- | --- |
| `GET /api/v1/documents/` | Bearer | `?search=&category=&status=&confidentiality=&tag=&file_type=&sort=&tab=&space=&page=&page_size=` | Paginated documents strictly scoped by `policies.scope_documents_for_user`. `space` supports `personal`, `department`, `public`. |
| `POST /api/v1/documents/upload/` | Bearer | `multipart/form-data`: `title`, `file`, optional `description`, `category`, `status`, `confidentiality`, `tags` | Validates size/extension, encrypts with Fernet, extracts PDF text, assigns user department, logs `upload`. |
| `GET /api/v1/documents/{id}/` | Bearer | — | Document detail with `versions`, `comments`, `canEdit`, `canDelete`, `canShare`, `isFavorite`, `requiresSignature`. |
| `PATCH /api/v1/documents/{id}/` | Bearer | `title`, `description`, `category`, `status`, `confidentiality`, `tags`, optional `file` + `versionNote` | Requires `can_edit_document`; snapshots previous file as `DocumentVersion`, logs `edit`. |
| `DELETE /api/v1/documents/{id}/` | Bearer | — | Soft-deletes document to trash (`can_edit_document`), logs `delete`. |
| `GET /api/v1/documents/{id}/file/` | Bearer | `?download=0\|1` | Decrypts and streams binary content (`Cache-Control: private, no-store`), logs `preview` or `download`. |
| `GET /api/v1/documents/categories/` | Bearer | — | Categories with user-scoped `docCount`. |
| `GET /api/v1/documents/tags/` | Bearer | — | Tags with user-scoped `docCount`. |
| `POST /api/v1/documents/{id}/favorite/` | Bearer | — | Toggles bookmark -> `{"favorited": bool, "totalFavorites": int}`. |
| `POST /api/v1/documents/{id}/comments/` | Bearer | `{"comment"}` | Adds comment (`201`) + logs `comment`. |
| `DELETE /api/v1/documents/comments/{comment_id}/` | Bearer | — | Deletes own comment (or Admin). |
| `POST /api/v1/documents/{id}/share/` | Bearer | `{"allowDownload": bool, "expiresInDays": int\|null}` | Requires `can_share_document` (blocks `restricted` for non-admin), logs `share`. |
| `GET /api/v1/documents/trash/` | Bearer | `?page=` | Paginated soft-deleted documents visible to user. |
| `POST /api/v1/documents/{id}/restore/` | Bearer | — | Restores from trash (`can_edit_document`), logs `restore`. |
| `GET /api/v1/templates/` | Bearer | `?category=&search=&page=` | Paginated active Org & user-Department templates. |
| `GET /api/v1/templates/{id}/download/` | Bearer | — | Decrypts and downloads template file + logs `download`. |

### C. Digital Signatures, Notifications (SSE) & Audit Logs
| Method & Path | Auth | Request / Query | Behavior |
| --- | --- | --- | --- |
| `GET /api/v1/signatures/pending/` | Bearer | `?page=` | Paginated pending `SignatureRequest` inbox for current user. |
| `GET /api/v1/signatures/sent/` | Bearer | `?page=` | Paginated `SignatureRequest` items sent by current user. |
| `GET /api/v1/signatures/signers/` | Bearer | — | Active colleagues (`id`, `username`, `fullName`, `role`, `department`) for request assignment. |
| `POST /api/v1/documents/{id}/signature-requests/` | Bearer | `{"assignedTo": userId, "message": "..."}` | Creates `SignatureRequest` (`201`) on viewable document and triggers SSE + email notification. |
| `POST /api/v1/signatures/{requestId}/sign/` | Bearer | `{"signature": "data:image/...", "useSaved": bool, "signerTitle", "signatureType", "notes"}` | Verifies assignee + pending state, executes SHA-256 signature, approves `review` docs, logs `sign`, notifies owner. |
| `POST /api/v1/signatures/{requestId}/decline/` | Bearer | `{"reason": "..."}` | Declines pending assigned request, logs `decline`, notifies requester. |
| `GET / PUT /api/v1/signatures/saved/` | Bearer | `{"signatureDataUrl", "title"}` *(on PUT)* | Fetch or update saved 1-click profile signature. |
| `GET /api/v1/signatures/certificates/{certificateId}/` | Bearer | — | Verifies SHA-256 document integrity (`isDocumentIntact`). |
| `GET /api/v1/notifications/` | Bearer | `?unread=0\|1&page=` | Paginated notification inbox plus `unreadCount`. |
| `GET /api/v1/notifications/stream/` | Bearer | Header `Last-Event-ID` or `?lastEventId=&once=1` | Real-time SSE (`text/event-stream`) emitting `connected` and `notification` events. |
| `POST /api/v1/notifications/{id}/read/` | Bearer | — | Marks notification as read and returns updated `unreadCount`. |
| `POST /api/v1/notifications/read-all/` | Bearer | — | Marks all user unread notifications as read. |
| `GET /api/v1/audit-logs/` | Admin / Manager / CEO | `?action=&user=&document=&search=&page=` | Paginated enterprise audit trail (`403` for standard employees). |

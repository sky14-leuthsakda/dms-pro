# DMS Pro — Mobile API `/api/v1/` Contract (Draft / Proposed)

> **Status:** **DRAFT — NOT YET IMPLEMENTED IN DJANGO.**  
> Do not treat any endpoint below as live. Backend implementation requires maintainer approval on authentication design, RBAC/Space Scope rules, and dependency additions (e.g., Django REST Framework, JWT, CORS) in Phase 3.

---

## 1. Verified Schema & Endpoint Mismatches (Mobile vs. Backend)

Before implementing `/api/v1/`, the backend/web maintainer and mobile team must reconcile these verified discrepancies between `mobile/src/` and `backend/`:

| Area | Current Mobile Expectation (`mobile/src/`) | Current Django Model / Logic (`backend/`) | Alignment Action Required |
| --- | --- | --- | --- |
| **Auth Flow & 2FA** | `authApi.login()` returns `LoginResponse { user, tokens, require2fa? }`; `AuthContext.tsx` immediately saves `res.tokens.accessToken` without checking `require2fa`. | Session login + `pre_2fa_user_id` session flag before `/2fa/verify/`. No Bearer token or JWT support yet. | Define whether `/auth/login/` returns `{ require2fa: true, tempToken }` (no access token yet) when 2FA is active, and update `AuthContext.tsx` accordingly. |
| **User Profile Fields** | `User` expects `fullName`, `department`, `role`, `is2faEnabled`. | Django `User` has `first_name`, `last_name`, `is_staff`, `is_superuser`, `groups` (`Editor`, `Manager`), `two_factor.is_enabled`. No `department` field exists yet. | Add `Department` model / profile relation (for Space Scope) and expose a computed `role` + `is2faEnabled` in the API serializer. |
| **Document Status** | `DocumentItem.status`: `'draft' \| 'published' \| 'archived'`. | `Document.STATUS_CHOICES`: `'draft' \| 'review' \| 'approved' \| 'archived'`. | Align Mobile TypeScript union to Django's `'draft' \| 'review' \| 'approved' \| 'archived'` (or define explicit mapping). |
| **Document Fields** | Expects `documentNumber`, `author: { id, username, fullName }`, `requiresSignature`. | `Document` has `uploaded_by`, `confidentiality`, `status`, `file_size`, `is_previewable()`. No `documentNumber` column exists. | Add `document_number` if needed, or remove from required v1 response and map `uploaded_by` cleanly. |
| **Category Fields** | `DocumentCategory` expects `{ id, name, slug }`. | `Category` has `{ id, name, description, icon, color }` — no `slug` field. | Either add `slug` migration or replace with `icon`/`color` in mobile types. |
| **Signature Request Status & Target** | `SignatureRequest` expects `status: 'pending' \| 'signed' \| 'rejected'`, `requestedAt`, `deadline`, and signs via `POST /signatures/{requestId}/sign/`. | `SignatureRequest` has `status: 'pending' \| 'signed' \| 'declined'`, `created_at`, no `deadline`; web `sign_document` takes `doc_id`. | Align status enum (`declined` vs `rejected`), expose `requestId`-based signing & decline endpoints that delegate to `signature_service`. |

---

## 2. Proposed `/api/v1/` Base URL, Auth, & Error Format

- **Base Path:** `/api/v1/`
- **Authentication (Pending Maintainer Approval):**
  - Recommended: Bearer JWT (`Authorization: Bearer <access_token>`) with short-lived access token + refresh token endpoint (`POST /api/v1/auth/refresh/`), stored exclusively in `expo-secure-store`.
  - All `/api/v1/` endpoints except `/auth/login/`, `/auth/2fa/verify/`, and `/auth/refresh/` require an authenticated user (`401 Unauthorized` otherwise).
- **Standard Error Envelope (Proposed):**
  ```json
  {
    "error": {
      "code": "permission_denied",
      "message": "Human-readable message",
      "details": {}
    }
  }
  ```
- **Standard Pagination Envelope (Proposed):**
  ```json
  {
    "count": 42,
    "next": "http://.../api/v1/documents/?page=2",
    "previous": null,
    "results": []
  }
  ```

---

## 3. Proposed Endpoint Groups (Phase 3 Scope)

### A. Authentication & Profile
| Method & Path | Purpose | Notes / Security Guardrails |
| --- | --- | --- |
| `POST /api/v1/auth/login/` | Authenticate username/password | Enforce same brute-force rate limit (`5` attempts / `15m` -> `429`). If 2FA enabled, return `require2fa: true` + short-lived `tempToken` (never issue full access token before 2FA). |
| `POST /api/v1/auth/2fa/verify/` | Verify 6-digit TOTP with `tempToken` | Return `{ user, tokens }`. Rate-limit invalid TOTP attempts. |
| `POST /api/v1/auth/refresh/` | Refresh expired access token | Rotate/blacklist refresh token on logout. |
| `POST /api/v1/auth/logout/` | Revoke refresh token & audit log | Record `AuditLog(action='logout')`. |
| `GET /api/v1/auth/me/` | Fetch current user profile, role, department, 2FA status | Used on app launch to validate stored token. |

### B. Documents & Space Scope
| Method & Path | Purpose | Notes / Security Guardrails |
| --- | --- | --- |
| `GET /api/v1/documents/` | List/search permitted documents | Filter via `DocumentPolicy` (Personal + Department + Org Public spaces, respecting `confidentiality`). Query params: `search`, `category`, `status`, `space`, `page`. |
| `GET /api/v1/documents/{id}/` | Document metadata, versions, comments | Enforce `DocumentPolicy.can_view(user, doc)`. Return `404` or `403` for unauthorized/deleted docs. |
| `GET /api/v1/documents/{id}/file/` | Stream decrypted preview or download | Enforce `DocumentPolicy.can_view`, log `preview`/`download` in `AuditLog`, set `Cache-Control: private, no-store`. |
| `POST /api/v1/documents/upload/` | Multipart file upload (`title`, `file`, `category`, `description`, `confidentiality`, `tags`) | Enforce upload RBAC, `validate_file_size` (`10MB`), `validate_file_extension`, encrypt via `EncryptedFileSystemStorage`. |
| `GET /api/v1/documents/categories/` | List categories with permitted counts | Used for upload & filter pickers. |
| `POST /api/v1/documents/{id}/favorite/` | Toggle bookmark/favorite | Only on viewable non-deleted documents. |

### C. Organization Templates (Proposed)
| Method & Path | Purpose | Notes / Security Guardrails |
| --- | --- | --- |
| `GET /api/v1/templates/` | List active organization & department templates | Visible to Employees/Managers/CEO within allowed space. |
| `GET /api/v1/templates/{id}/download/` | Download template starter file | Read-only for standard employees; Admin/authorized staff manage templates on Web. |

### D. Digital Signatures (Employee Request → Manager/CEO Sign)
| Method & Path | Purpose | Notes / Security Guardrails |
| --- | --- | --- |
| `GET /api/v1/signatures/pending/` | List `SignatureRequest` items assigned to current user (`status='pending'`) | Primary mobile inbox for Managers and CEO. |
| `GET /api/v1/signatures/sent/` | List `SignatureRequest` items sent by current user | Lets Employees track pending/signed/declined status. |
| `POST /api/v1/documents/{id}/signature-requests/` | Request signature from Manager/CEO (`assigned_to`, `message`) | Requires `DocumentPolicy.can_view(user, doc)` and valid assignee. |
| `POST /api/v1/signatures/{requestId}/sign/` | Sign assigned request (`signature` base64, `signer_title`, `notes`, or `use_saved`) | Verify `request.assigned_to == user` and `status == 'pending'`; delegate to `signature_service.execute_document_signature`. |
| `POST /api/v1/signatures/{requestId}/decline/` | Decline assigned request (`reason`) | Verify `request.assigned_to == user` and `status == 'pending'`; delegate to `signature_service.decline_signature_request`. |

---

## 4. Implementation Gate

Before writing any `/api/v1/` serializer, URL, or view:
1. Maintainer approves the authentication mechanism (JWT vs. alternative) and Space Scope/Department schema.
2. Maintainer approves adding DRF/JWT/CORS dependencies to `backend/requirements.txt`.
3. Backend tests (`APITestCase`) are planned alongside every endpoint to verify authentication, RBAC, confidentiality isolation, and encrypted file handling.

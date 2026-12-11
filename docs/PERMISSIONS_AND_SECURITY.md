# DMS Pro — RBAC, Security Guardrails, and Known Gaps

> **Purpose:** Define the target Role-Based Access Control (RBAC) matrix, document existing security controls, and list verified backend/client security gaps that must be resolved before production rollout or mobile API release.

---

## 1. Roles Overview

### Current Implementation in Code
Roles currently exist as a mix of Django built-in flags and `Group` names (`backend/accounts/services/auth_service.py`):
- **Superuser** (`user.is_superuser = True`)
- **Admin** (`user.is_staff = True`)
- **Manager** (`Group(name='Manager')`, `is_staff = False`)
- **Editor** (`Group(name='Editor')`, `is_staff = False`)
- **Standard User / Employee** (`is_staff = False`, no special group)

### Target Organizational Roles (Proposed Alignment)
To align with company operations across Web and Mobile:
- **Superuser / System Admin (`Admin`):** Full system configuration, user & department management, template management, audit log oversight, and policy administration (primarily via Web).
- **Executive (`CEO`):** Organization-wide visibility (subject to explicit policy), fast signature approval/decline queue on Mobile, and high-level metrics access.
- **Department Head (`Manager`):** Dashboard access, department space oversight, approval/signature authority for department requests, and category/tag organization.
- **Content Contributor (`Editor`):** Upload, edit, and organize documents and templates within assigned spaces.
- **Employee (`User`):** Upload own documents, read Organization/Department permitted documents, download templates, comment, favorite, and send signature requests to Manager/CEO.

---

## 2. Target RBAC Permission Matrix (Proposed Policy Standard)

| Capability | Employee (`User`) | Editor | Manager | CEO | Admin / Staff |
| --- | :---: | :---: | :---: | :---: | :---: |
| View Organization Public docs & Templates | Yes | Yes | Yes | Yes | Yes |
| View Department docs (`internal`) | Own Dept | Own Dept | Own Dept | All Depts | All Depts |
| View `confidential` / `restricted` docs | Owner / Explicit | Owner / Dept Policy | Dept Policy | Yes | Policy-governed |
| Upload new documents | Configurable (Yes in Dept/Personal) | Yes | Yes | Yes | Yes |
| Edit / Soft-delete documents | Own only | Own / Dept | Dept | Own | All |
| Permanent delete & Empty trash | Own trash only | Own trash only | Dept / Own | Own | All |
| Create Public Share Link (`/share/<pk>/`) | Owner / Explicit | Yes | Yes | Yes | Yes |
| Manage Categories, Tags, Org Templates | No | Optional | Optional | No | Yes |
| Request Signature from Manager / CEO | Yes | Yes | Yes | Yes | Yes |
| Sign / Decline assigned SignatureRequest | Assigned user | Assigned user | Assigned user | Assigned user | Assigned user |
| View Analytics Dashboard (`/dashboard/`) | No | No | Yes | Yes | Yes |
| View & Export Audit Logs (`/audit-log/`) | No | No | Dept (Optional) | Read-only (Optional) | Yes |
| Manage Users & Roles (`/users/`) | No | No | No | No | Yes |

> **Note:** Implement these rules in centralized **`policies.py`** modules (see [ARCHITECTURE.md](ARCHITECTURE.md)) rather than scattering `is_staff` checks across views and templates.

---

## 3. Existing Security Guardrails (Verified in Codebase)

1. **Authentication & Brute-Force Protection (`backend/accounts/services/auth_service.py`):**
   - Cache-backed login rate limiting: locks `username` for 15 minutes (`LOCKOUT_DURATION = 900s`) after 5 failed attempts (`MAX_LOGIN_ATTEMPTS = 5`), returning HTTP `429` on AJAX login.
   - Generic invalid credential errors without echoing submitted passwords (`accounts/tests.py`).
   - TOTP Two-Factor Authentication (`UserTwoFactor` via `pyotp`, `valid_window=1`).
2. **Encryption at Rest (`backend/documents/storage.py`):**
   - `EncryptedFileSystemStorage` encrypts document files and version files with `cryptography.fernet.Fernet` using `settings.FILE_ENCRYPTION_KEY` on `_save` and decrypts on `_open`.
3. **File Upload Validation (`backend/documents/validators.py`, `backend/accounts/forms.py`):**
   - Documents: max size `10 MB` (`MAX_FILE_SIZE`), extension whitelist (`ALLOWED_EXTENSIONS`: `.pdf`, `.doc`, `.docx`, `.xls`, `.xlsx`, `.ppt`, `.pptx`, `.jpg`, `.jpeg`, `.png`). Note: `.txt` is listed in `Document.is_previewable()` but is not in `ALLOWED_EXTENSIONS`.
   - Profile avatars: validated via `ProfileImageForm` (`ImageField` + max `5 MB`), served privately via `/profile/avatar/` with `Cache-Control: private, no-store` (`accounts/views/auth_views.py`).
4. **Digital Signature Integrity (`backend/services/crypto_service.py`, `backend/signatures/models.py`):**
   - Computes `SHA-256` file hash (`calculate_file_hash` with stream rewind and chunked reads) stored on `DocumentSignature.document_hash`.
   - Constant-time verification (`hmac.compare_digest`) via `verify_file_hash` and HMAC manifest seals (`generate_signature_manifest_seal`).
5. **Audit Trail (`backend/services/audit_service.py`):**
   - Centralized `log_enterprise_action` records user, action, document, description, timestamp, and client IP (`X-Forwarded-For` first hop or `REMOTE_ADDR`).
6. **Production HTTP Hardening (`backend/core/settings.py`):**
   - When `DEBUG=False`: `SECURE_SSL_REDIRECT`, `SESSION_COOKIE_SECURE`, `CSRF_COOKIE_SECURE`, `SECURE_CONTENT_TYPE_NOSNIFF`, `X_FRAME_OPTIONS = 'DENY'`, and HSTS (`31536000s`) are enabled.

---

## 4. Verified System & Security Gaps (Action Required Before Production / Mobile API)

| Severity | Area | Current Verified Behavior | Required Fix / Guardrail |
| :---: | --- | --- | --- |
| **Critical** | **Document Confidentiality & Space Isolation** | `selectors.filter_documents`, `get_document_detail`, `document_serve`, and `get_quick_search_results` return all non-deleted documents to any logged-in user without checking `confidentiality` or `Department`. | Enforce centralized `DocumentPolicy.can_view(user, doc)` in every selector, detail view, file-serve view, bulk action, and future API endpoint. |
| **High** | **Audit Log Access Control** | `audit_log_list` and `audit_log_export_csv` (`backend/documents/views/analytics_views.py`) only require `@login_required`. Any standard user can view and export all system audit logs. | Restrict audit log viewing and CSV export to Admin/Staff (or explicit policy-approved roles). |
| **High** | **Upload Permission Mismatch** | `can_user_upload(user)` (`backend/documents/services/document_service.py`) returns `True` for all authenticated users (line 33), contradicting the Editor/Admin error message in `document_views.py`. | Align `can_user_upload` with the approved RBAC policy and add unit tests for unauthorized upload attempts. |
| **High** | **Public Share Creation Permission** | `document_share_create` (`backend/documents/views/share_views.py`) allows any authenticated user to generate a public share token for any non-deleted document without checking ownership/edit rights. | Require `can_share_document(user, document)` before creating share links, and forbid public sharing of `restricted` documents unless explicitly allowed. |
| **High** | **Mobile API Authentication & CORS** | `/api/v1/` does not exist; `mobile/` expects Bearer tokens, while Django only uses session cookies. `django-cors-headers` is not configured. | Approve and implement `/api/v1/` auth lifecycle (e.g., short-lived JWT + refresh token + 2FA verification + token revocation) before enabling mobile login. |
| **Medium** | **Encryption Key Startup Check & Memory Streaming** | `FILE_ENCRYPTION_KEY` is not validated at Django startup (`settings.py`), so missing key crashes at `_get_fernet()`. `EncryptedFileSystemStorage` reads whole files into memory and writes to local container disk (`MEDIA_ROOT`). | Validate `FILE_ENCRYPTION_KEY` on startup when encryption is active; plan persistent/object storage (e.g., S3/volume) and chunked encryption or size enforcement for production. |
| **Medium** | **IP Spoofing & Lockout Keying** | `log_enterprise_action` trusts raw `HTTP_X_FORWARDED_FOR` unconditionally; login lockout keys only by `username` (allowing username lockout DoS or unthrottled password spraying across usernames). | Parse `X-Forwarded-For` only behind trusted proxies; add IP + username rate limiting. |
| **Medium** | **Default `SECRET_KEY` & `ALLOWED_HOSTS` Fallbacks** | `settings.py` falls back to a hardcoded insecure `SECRET_KEY` and `ALLOWED_HOSTS = ["*"]` if env vars are omitted. | Fail fast when `DEBUG=False` and `SECRET_KEY` or `ALLOWED_HOSTS` are missing/default. |
| **Medium** | **Signature Request & Bulk Action Ownership** | `bulk_document_actions` (`trash`, `category`) in `document_views.py` does not consistently enforce per-document edit permissions across all selected IDs; `sign_document` does not restrict who can sign outside `SignatureRequest`. | Enforce per-object authorization in bulk services and clarify whether ad-hoc signing requires document access + role permission. |
| **Low** | **Synchronous PDF Extraction & Email** | `extract_pdf_text` and `notify_admins_new_document` run synchronously inside HTTP requests; `notify_admins_new_document` hardcodes `http://127.0.0.1:8000/`. | Move link base URL to settings/env (`SITE_URL`) and consider async worker tasks for large files/email. |

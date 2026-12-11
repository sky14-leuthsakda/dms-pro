# DMS Pro — Architecture & Clean Code Standards

> **Purpose:** Establish the clean-code architecture pattern for Django (`backend/`), clarify how server-rendered Web and the planned `/api/v1/` Mobile API share business logic, and guide refactoring without breaking existing behavior.

---

## 1. Repository Architecture Overview

```text
DMS-PRO/
├── backend/                  # Django 5.2 project (core, apps, shared infrastructure services)
│   ├── core/                 # Settings, root URLs, WSGI
│   ├── accounts/             # Auth, 2FA, user profiles, role management
│   ├── documents/            # Documents, versions, categories, tags, shares, audit logs
│   ├── signatures/           # Digital signatures, certificates, signature requests
│   └── services/             # Cross-app infrastructure services (audit, crypto, pdf)
├── frontend/                 # Django templates, static JS/CSS (Bootstrap -> Tailwind + DaisyUI)
├── mobile/                   # Expo React Native + TypeScript client (Lao-only v1)
└── docs/                     # Engineering documentation & API specifications
```

---

## 2. Django Clean Architecture: Service–Selector–Policy Pattern

DMS Pro follows a modular **Service–Selector–Policy** architecture so **Web Views** and **Mobile `/api/v1/` Views** never duplicate business rules or access checks.

```mermaid
flowchart TD
    Web["Web Views (Django Templates / AJAX)"] --> Policy["policies.py (RBAC & Space Scope)"]
    Api["Mobile REST API (/api/v1/ Views & Serializers)"] --> Policy
    Web --> Selectors["selectors.py (Read Queries & Filtering)"]
    Api --> Selectors
    Web --> Services["services/ (Write Operations & Transactions)"]
    Api --> Services
    Policy --> Models["models.py (Schema & Constraints)"]
    Selectors --> Policy
    Selectors --> Models
    Services --> Policy
    Services --> Models
    Services --> Infra["backend/services/ (Audit, Crypto, PDF)"]
```

### Layer Responsibilities & Rules

| Layer | File / Package | Allowed Responsibilities | Forbidden Practices |
| --- | --- | --- | --- |
| **Transport (Web)** | `<app>/views/*.py`, `forms.py` | Parse HTTP requests, validate Django forms, call `policies`/`selectors`/`services`, return HTML templates, redirects, or web AJAX `JsonResponse`. | Direct complex ORM queries, business mutations, or duplicating permission logic. |
| **Transport (API)** *(Planned)* | `api/v1/` (DRF ViewSets/APIViews + Serializers) | Parse JSON/multipart requests, authenticate API tokens, call the **same** `policies`/`selectors`/`services`, return versioned JSON responses. | Depending on HTML templates, Django messages, or bypassing `policies`. |
| **Authorization** *(Recommended addition)* | `<app>/policies.py` | Centralize RBAC & Space Scope checks (`can_view_document`, `can_edit_document`, `can_share_document`, `can_view_audit_logs`) and queryset scoping (`scope_documents_for_user`). | Database writes or HTTP response creation. |
| **Read Queries** | `<app>/selectors.py` | Optimized ORM read queries (`select_related`, `prefetch_related`), filtering, aggregations, dashboard metrics. Accept `user` to enforce scope. | Creating, updating, or deleting database records. |
| **Business Logic** | `<app>/services/*.py` | Domain write workflows (`create_document`, `update_document`, `execute_document_signature`), `@transaction.atomic` boundaries, triggering audit logs and notifications. Raise explicit domain exceptions on invalid state/permission. | Importing `render()`, `redirect()`, `django.contrib.messages`, or HTML template names. |
| **Shared Infrastructure** | `backend/services/*.py` | Cross-cutting technical utilities: `audit_service.py`, `crypto_service.py`, `pdf_service.py`. | Importing app views or UI presentation rules. |
| **Data Models** | `<app>/models.py` | Database fields, relations, constraints, indexes, and pure domain helpers (`is_valid()`, `is_document_intact()`). | Embedding HTML/CSS icon classes (e.g., Bootstrap `bi-*` classes) or request-handling logic. |

---

## 3. Clean-Code Refactoring Checklist for Django

Verified technical debt to clean up incrementally as related modules are touched:

1. **Extract `policies.py` per app:** Move scattered role checks (`is_staff`, `is_superuser`, `Group(name='Editor')`, `Group(name='Manager')`) out of views and services into `policies.py` so Web and `/api/v1/` enforce identical RBAC and Space Scope rules.
2. **Wrap Multi-Step Writes in `@transaction.atomic`:** Ensure operations that update multiple tables (e.g., `create_document`, `update_document` + `DocumentVersion`, `execute_document_signature` + `SignatureRequest` + `Document.status` + `AuditLog`) succeed or roll back atomically.
3. **Decouple UI Class Names from Models:** `Document.file_icon()` in `backend/documents/models.py` currently returns Bootstrap CSS classes (`bi-filetype-pdf document-type-icon`). Move icon/badge presentation mapping to template tags or serializers so Web (DaisyUI) and Mobile (Lucide icons) do not depend on Bootstrap class names in the database layer.
4. **Standardize Service Error Handling:** Replace mixed `(bool, message)` tuple returns or silent `except Exception:` blocks with explicit typed domain exceptions (`PermissionDenied`, `ValidationError`, or custom domain errors) caught cleanly by Web views and DRF exception handlers.
5. **Split `core/settings.py` by Environment (Optional Scaling Step):** Separate `base.py`, `local.py`, and `production.py` when adding DRF/CORS/storage configuration, and validate required production secrets (`SECRET_KEY`, `FILE_ENCRYPTION_KEY`) at startup.

---

## 4. Core Domain Data Model Overview

```mermaid
erDiagram
    User ||--o| UserProfile : has
    User ||--o| UserTwoFactor : has
    User ||--o| SavedSignature : has
    User ||--o{ Document : uploads
    Category ||--o{ Document : categorizes
    Document }o--o{ Tag : tagged_with
    Document ||--o{ DocumentVersion : has_versions
    Document ||--o{ DocumentFavorite : favorited_by
    Document ||--o{ DocumentComment : has_comments
    Document ||--o{ DocumentShare : shared_via
    Document ||--o{ DocumentSignature : signed_by
    Document ||--o{ SignatureRequest : requests
    Document ||--o{ AuditLog : audited_in
```

*Planned additions (require Phase 3 design approval before migrations):*
- `Department` (and user membership / manager assignment) for **Department Space Scope**.
- `DocumentTemplate` (starter file + category/department scope + active flag) for **Organization Templates**.

---

## 5. Web Frontend Strategy (Node.js Tooling vs. Separate SPA)

- **Approved Target (`AGENTS.md` / `ROADMAP.md` Phases 4–5):** Retain Django server-rendered templates and adopt **Tailwind CSS + DaisyUI** compiled via **Node.js (`npm`) build tooling** inside `frontend/` (removing Bootstrap 5 and `modern-dms.css` incrementally page by page).
- **Why this fits best right now:** Developers can leverage Node.js (`package.json`, Tailwind CLI/Vite, shared design token scripts, Alpine.js/HTMX if approved) without rewriting 20+ existing Django views/forms/CSRF flows into a separate React/Next.js frontend before `/api/v1/` exists.
- **Future Option:** Only consider decoupling the Web UI into a standalone Node/React/Next.js app *after* `/api/v1/` (Phase 3) is complete, tested, and formally approved via an `AGENTS.md` and `ROADMAP.md` update.

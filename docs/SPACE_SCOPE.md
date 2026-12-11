# DMS Pro — Space Scope and Client Boundaries

> **Status:** Baseline + Proposed Target Scope (Phase 2/3 planning reference)  
> **Rule:** Items marked **Current** reflect verified behavior in the codebase today. Items marked **Proposed** require a focused plan and explicit maintainer approval before backend or mobile implementation.

## 1. Purpose

This document defines the **Space Scope** (visibility boundaries, client responsibilities, and feature scope) across DMS Pro so the backend/web maintainer and the mobile team share the same model of who can see, manage, template, and sign documents.

---

## 2. Client Scope: Web Console vs. Mobile App

| Dimension | Web Application (`frontend/` + Django Templates) | Mobile Application (`mobile/` — Expo) |
| --- | --- | --- |
| **Primary Audience (Proposed)** | **Admin / System Management console** (plus permission-gated access for staff/managers/users as configured by RBAC). | **Department daily operations**: Employees, Department Managers, and Executives (CEO). |
| **Core Responsibilities** | User & role administration, department/space setup, category & tag management, organization document templates, audit log inspection & CSV export, system dashboard, full document administration, and certificate verification. | Simple daily workflows: browse/search permitted documents, upload & store files, use organization templates, request signatures from Managers/CEO, and review/sign pending requests easily. |
| **Current Implementation** | Implemented as server-rendered Django templates (`accounts`, `documents`, `signatures`) using Django session auth. | UI screens and API client exist under `mobile/src/`, but `/api/v1/` backend endpoints are **not implemented yet** (see [api/README.md](api/README.md)). |
| **Language** | Lao UI (with English technical docs/comments). | Lao-only for initial release. |

> **Open Decision (Confirm Before Phase 3/5 Execution):** Decide whether non-admin employees keep limited self-service Web access (permission-gated) or whether Web becomes strictly an Admin/Back-office portal while Employees/Managers/CEO operate primarily on Mobile.

---

## 3. Document Space Scope Model

Currently, Django queries return all non-deleted documents regardless of department or confidentiality (`Document.objects.filter(is_deleted=False)` in `backend/documents/selectors.py`). To support enterprise teams safely, DMS Pro defines three logical **Spaces**:

| Space | Scope & Ownership | Who Can View (Proposed Target) | Typical Content |
| --- | --- | --- | --- |
| **Personal Space** | Private drafts or personal working files owned by `uploaded_by` (e.g. `status='draft'`). | Document owner (`uploaded_by`), plus explicit admin/compliance override where permitted. | Drafts, personal uploads before submitting to a department or signature workflow. |
| **Department Space** | Documents scoped to a specific organizational unit (`Department`, **Proposed model** — not yet in `models.py`). | Active members and Managers of that department, plus Admin/CEO when allowed by confidentiality rules. | Internal SOPs, department contracts, invoices, team reports. |
| **Organization / Public Space** | Company-wide shared documents and **Organization Document Templates** (`confidentiality='public'` or `is_org_template=True`). | All authenticated organization users (Web & Mobile); read-only for standard employees unless granted Editor/Admin rights. | Company policies, official letterheads, request forms, approved org-wide announcements. |

### External Share Scope (`DocumentShare`)
- Public share links (`/s/<token>/`) expose **only** the targeted document if the share record exists, has not expired (`expires_at`), and `document.is_deleted == False`.
- Download permission on public links is controlled per share (`allow_download`).

---

## 4. Document & Workflow Templates Scope (Proposed)

Currently, DMS Pro has **no template model** in `backend/documents/models.py`. The planned **Templates** capability covers:

1. **Organization Document Templates (Admin-managed on Web):**
   - Admins/authorized staff publish reusable starter files (e.g., `.docx`, `.xlsx`, `.pdf` forms such as leave requests, expense approvals, memos) categorized by Department or Organization-wide scope.
   - Employees and Managers on Mobile/Web can browse, preview, and download templates to create new submissions.
2. **Signature / Approval Routing (Future Extension):**
   - Employees upload a completed document and assign a `SignatureRequest` to their Department Manager or CEO.
   - Sequential or multi-step approval templates (e.g., `Employee -> Department Manager -> CEO`) are **Out of Scope** for initial v1 unless explicitly approved in a Phase 3/6 task plan; current `SignatureRequest` supports direct single-assignee requests (`requester` -> `assigned_to`).

---

## 5. In-Scope vs. Out-of-Scope Summary

### In-Scope (Current + Planned Phases 1–6)
- Encrypted file storage at rest (`EncryptedFileSystemStorage` with Fernet).
- Role-based access control (RBAC) across `Admin`, `Manager`, `CEO`, `Editor`, `Employee` (see [PERMISSIONS_AND_SECURITY.md](PERMISSIONS_AND_SECURITY.md)).
- Document lifecycle (`draft` -> `review` -> `approved` -> `archived`), soft delete/trash, version history, comments, favorites, and audit logging.
- Digital signature capture, SHA-256 document integrity verification, stamped PDF certificate download, and pending signature requests.
- Versioned `/api/v1/` REST API for Expo mobile integration (Phase 3).

### Explicitly Out-of-Scope (Unless Approved Separately)
- Multi-company / SaaS multi-tenancy (separate isolated organizations on one database).
- Real-time collaborative document editing (e.g., Google Docs-style live editing).
- Automatic OCR / AI document extraction for scanned images or Office files (current extraction is synchronous PDF text only).
- Mobile offline-first local database sync (initial mobile release requires network connectivity with clear offline/error states).
- Multi-language switcher UI on Mobile (initial release is Lao-only per [AGENTS.md](../AGENTS.md)).

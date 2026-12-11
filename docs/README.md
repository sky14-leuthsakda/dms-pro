# Documentation Index

- [Engineering roadmap](ROADMAP.md) — architecture status, implementation phases, and exit criteria.
- [Space scope and client boundaries](SPACE_SCOPE.md) — Web vs. Mobile responsibilities, Personal/Department/Organization spaces, templates scope, and in-scope boundaries.
- [RBAC, security guardrails, and known gaps](PERMISSIONS_AND_SECURITY.md) — role permission matrix, existing security controls, and verified backend/security gaps to fix.
- [Architecture and clean-code standards](ARCHITECTURE.md) — Django Service–Selector–Policy pattern, refactoring checklist, data model overview, and web frontend build strategy.
- [Shared design system](DESIGN_SYSTEM.md) — canonical color tokens (`#2563EB`), typography, spacing, and Web/Mobile token alignment gaps.
- [API status and inventory](api/README.md) — current Django JSON/AJAX behavior and the mobile client's unimplemented API expectations.
- [Mobile API `/api/v1/` contract (Draft)](api/V1_CONTRACT.md) — proposed REST API endpoints and verified schema mismatches between `mobile/src/` and `backend/`.

Repository-level contributor instructions remain in [AGENTS.md](../AGENTS.md), and general setup instructions remain in [README.md](../README.md).

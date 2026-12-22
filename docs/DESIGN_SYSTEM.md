# SkyDocs — Shared Design System & Token Specification

> **Purpose:** Define one canonical visual language for Web (`frontend/` — Tailwind CSS + DaisyUI target) and Mobile (`mobile/` — NativeWind + React Native Reusables target), centered on the approved primary brand color `#2563EB` and unified **SkyDocs** (formerly DMS Pro) brand identity.

---

## 1. Current Alignment Status (Verified)

| Client | Current Styling | Primary Color Currently in Code | Alignment Gap |
| --- | --- | --- | --- |
| **Web (`frontend/`)** | Bootstrap 5.3 CDN + `frontend/static/css/modern-dms.css` | `#2563eb` (`--primary` in `modern-dms.css`) | Needs incremental migration to Tailwind CSS + DaisyUI (Phases 4–5). |
| **Mobile (`mobile/`)** | React Native `StyleSheet` (`mobile/src/theme/colors.ts`) | `#2563EB` (Aligned to shared Blue primary) | Shared `BrandLogo` SVG and `colors.ts` are aligned to `#2563EB`; NativeWind + React Native Reusables migration remains planned for Phase 4. |

---

## 2. Canonical Color Tokens (Light Mode Baseline)

Derived from the approved `#2563EB` primary color and `frontend/static/css/modern-dms.css`:

| Semantic Token | Hex Value | Usage |
| --- | --- | --- |
| `primary` | `#2563EB` | Primary CTA buttons, active navigation items, links, brand accents |
| `primaryHover` / `primaryDark` | `#1D4ED8` | Hover/pressed state for primary interactive elements |
| `primaryLight` / `primarySubtle` | `#EFF6FF` | Soft highlight background, active pills, selected rows |
| `background` | `#F8FAFC` | App canvas background |
| `surface` / `card` | `#FFFFFF` | Cards, modals, drawers, sidebar |
| `border` | `#E2E8F0` | Card borders, dividers, input borders |
| `textPrimary` | `#0F172A` | Headings, primary body text |
| `textSecondary` | `#475569` | Secondary descriptions, table subtitles |
| `textMuted` | `#94A3B8` | Placeholders, timestamps, helper text |
| `success` / `successLight` | `#16A34A` / `#F0FDF4` | Approved status, completed signatures, success toasts |
| `warning` / `warningLight` | `#D97706` / `#FFFBEB` | Review/pending status, warning alerts |
| `danger` / `dangerLight` | `#DC2626` / `#FEF2F2` | Destructive actions, errors, restricted/expired badges |
| `info` / `infoLight` | `#0284C7` / `#F0F9FF` | Informational banners, metadata chips |

---

## 3. Typography & Layout Tokens

- **Fonts:**
  - Latin / Numbers: `Lexend` (weights `300`, `400`, `500`, `600`, `700`)
  - Lao script: `Noto Sans Lao` (weights `300`, `400`, `500`, `600`, `700`)
  - Web fallback stack: `'Lexend', 'Noto Sans Lao', sans-serif`
- **Border Radius:**
  - `sm`: `6px` (badges, small controls)
  - `md`: `10px` (inputs, buttons)
  - `lg`: `14px` (cards, dropdowns)
  - `xl`: `16px` (modals, auth containers)
  - `pill`: `9999px` (chips, status pills)
- **Spacing Scale:** `4px` base grid (`4`, `8`, `12`, `16`, `20`, `24`, `32`, `40`, `48`).

---

## 4. Document Status & Confidentiality Badge Semantics

| Concept | Value | Recommended Semantic Tone |
| --- | --- | --- |
| **Document Status** | `draft` | Neutral (`Slate`) |
| | `review` | Warning (`Amber`) |
| | `approved` | Success (`Green`) |
| | `archived` | Muted (`Slate`) |
| **Confidentiality** | `public` | Info (`Sky`) |
| | `internal` | Primary (`Blue`) |
| | `confidential` | Warning (`Amber`) |
| | `restricted` | Danger (`Red`) |
| **Signature Request** | `pending` | Warning (`Amber`) |
| | `signed` | Success (`Green`) |
| | `declined` | Danger (`Red`) |

---

## 5. Brand & Localization Rules

- **Brand Name & Mark:** **SkyDocs** — keep one shared brand mark (4-quadrant rounded square with folded document corner and central 4-point star in `#2563EB` / `#0284C7`) and wordmark across Web (`frontend/static/img/favicon.svg`, `logo-mark.svg`, `manifest.json`) and Mobile (`mobile/src/components/common/BrandLogo.tsx`, `app.json`, splash/onboarding/login screens).
- **Mobile Navigation & Layout Standard:** Mobile uses a pure native stack around the Floating Pill Bottom Tab Bar (no hamburger side drawer on mobile), with a curved royal-blue dashboard header, overlapping hero summary card, 4-column quick-action grid, and grouped settings cards on the profile screen.
- **Lao-First Copy:** Initial Mobile release is Lao-only; Web is Lao-first. Avoid truncating Lao diacritics/vowels by using sufficient line height (`leading-relaxed` / `1.5+`) on headings and buttons.
- **No Hard-Coded Colors:** Screens and components on both Web and Mobile must reference semantic tokens rather than raw hex values.

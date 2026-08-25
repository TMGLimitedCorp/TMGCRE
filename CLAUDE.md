# Design system

`app/globals.css` is the single source of truth for color, type, spacing,
buttons, cards, tables, badges, and form fields. When adding or editing UI:

- Use the existing classes (`.btn`/`.btn-primary`/`.btn-secondary`/`.btn-danger`,
  `.card`, `.field`, `.table`, `.tab-bar`/`.tab-button`, `.stat-tile`) instead
  of writing new inline colors, borders, or radii. If nothing fits, add a new
  class to `globals.css` following the existing token names (`--color-*`,
  `--radius-*`) rather than hardcoding a hex value in a component.
- Use `app/Badge.tsx` for status-like labels (stage, asset class). Stage
  color-coding lives in `STAGE_BADGE_VARIANT` (`lib/dealConstants.ts`).
- Site-wide chrome (header, page container) lives in `app/layout.tsx` +
  `app/SiteHeader.tsx` and the `.page`/`.page-narrow` classes — wrap new
  top-level pages in `<main className="page">` rather than repeating
  padding/maxWidth inline.
- Dark theme only, intentionally (near-black shell, mint accent, brass for
  the primary CTA — see `design_handoff_deal_tracker/` for the Aug 2026
  redesign this came from) — this is an internal tool, not a consumer
  product, and one well-tuned theme beats a half-tested light/dark toggle.
- Three fonts via `next/font/google` (see `app/layout.tsx`), not raw
  `font-family` strings: Instrument Sans (`--font-sans`, UI/body),
  Instrument Serif (`--font-serif`, page titles/deal names/memo body), IBM
  Plex Mono (`--font-mono`, all numerics, tags, column headers).
- No owner/assignee anywhere in the UI (deliberately removed in the Aug
  2026 redesign) — no avatars, no initials, no "assigned to" text. The
  `owner_id` column and its access-control logic (`lib/dealAccess.ts`)
  stay; just don't surface who owns a deal.

Inline `style={{...}}` is still fine for one-off layout (flex/grid
structure, spacing between specific elements) — it's just colors, borders,
radii, and component chrome that should come from the classes above.

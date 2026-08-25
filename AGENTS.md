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
- Site-wide chrome lives in `app/layout.tsx` + `app/SiteHeader.tsx`: a 198px
  left sidebar (`.site-sidebar`) plus a 54px breadcrumb header
  (`.breadcrumb-header`), wrapping every page except `/login`. Use the
  `.page`/`.page-narrow` classes for page containers — wrap new top-level
  pages in `<main className="page">` rather than repeating padding/maxWidth
  inline.
- Cream/light theme only, intentionally (deep emerald accent, no brass, no
  serif — see the second, superseding Aug 2026 design handoff) — this is an
  internal tool, not a consumer product, and one well-tuned theme beats a
  half-tested light/dark toggle. The *first* Aug 2026 handoff (near-black
  shell, mint, brass, three fonts) was superseded by this one; if you find
  old dark-palette hexes or `--color-brass*`/`--font-serif` references
  anywhere, they're a regression, not a variant to preserve.
- Two fonts via `next/font/google` (see `app/layout.tsx`), not raw
  `font-family` strings: Inter Tight (`--font-sans`, the entire UI
  including page titles — no serif anywhere) and Geist Mono (`--font-mono`,
  for figures that sit in a column and must align: table cells, the
  sensitivity grid, static read-outs, tags). Display figures (stat cards,
  KPI numbers) use the **sans** with tabular numerals via the `.fig` helper
  or `.stat-value`, not mono — mono is for column alignment only, not every
  number. Never use the CSS `font:` shorthand on a numeric element; it
  resets `font-variant-numeric` to `normal` and silently kills tabular
  figures.
- Contrast discipline: `--color-accent` (#12805C) is for solid fills with
  white ink, borders, and icon strokes — it does NOT pass 4.5:1 as text on
  its own tints (`--color-accent-bg`, `--color-accent-bg-2`, heat cells).
  Use `--color-accent-deep` for accent-colored text anywhere. Don't delete
  `--color-text-disabled` or `--color-danger-border` — `.rail-step` and
  `.btn-danger` consume them.
- No owner/assignee anywhere in the UI (deliberately removed in the first
  Aug 2026 redesign, still true) — no avatars, no initials, no "assigned
  to" text. The `owner_id` column and its access-control logic
  (`lib/dealAccess.ts`) stay; just don't surface who owns a deal.

Inline `style={{...}}` is still fine for one-off layout (flex/grid
structure, spacing between specific elements) — it's just colors, borders,
radii, and component chrome that should come from the classes above.

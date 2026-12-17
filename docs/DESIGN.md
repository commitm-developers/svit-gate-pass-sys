# SGPS Design System ("Glass + Soft")

Source of truth for the SVIT Gate Pass System UI redesign.

## 1. Color Tokens

| Token           | Hex / Value | Usage                                                                                  |
| --------------- | ----------- | -------------------------------------------------------------------------------------- |
| `--brand`       | `#6C32E1`   | Primary actions, active focus rings, active nav icons                                  |
| `--brand-dark`  | `#5B25C9`   | Primary hover, links & primary text on pastel gradient                                 |
| `--brand-tint`  | `#EFE9FD`   | Soft purple tint for highlights & placeholders                                         |
| `--brand-black` | `#06030E`   | Brand emblem dark surface                                                              |
| `--ink`         | `#14112B`   | Headings, strong values, primary labels                                                |
| `--body`        | `#3B3A56`   | Body copy                                                                              |
| `--muted`       | `#53526E`   | Secondary/helper copy (darkened from `#5F5E7A` for >= 4.5:1 contrast on lavender blob) |
| `--bg-base`     | `#EEF0FB`   | Base page background                                                                   |

### Page Background

Static fixed layer (`body::before`, `position: fixed; inset: 0; z-index: -1; pointer-events: none`) with four soft radial gradients over `#EEF0FB`:

- Lavender: `rgba(167, 139, 250, 0.35)`
- Mint: `rgba(110, 231, 183, 0.30)`
- Sky: `rgba(125, 211, 252, 0.30)`
- Peach: `rgba(253, 186, 116, 0.18)`

Never animate `body::before`.

## 2. Surfaces

- **Glass (`.glass`)**: `rgba(255, 255, 255, 0.55)`, `backdrop-filter: blur(16px) saturate(140%)`, `1px solid rgba(255, 255, 255, 0.7)`, shadow `0 8px 32px rgba(31, 38, 135, 0.10)` + inset top highlight, radius `24px`.
  - Fallback under `@supports not (backdrop-filter: blur(1px))` and `@media (prefers-reduced-transparency: reduce)`: `rgba(255, 255, 255, 0.94)` with `backdrop-filter: none`.
- **Solid (`.solid`)**: `#FFFFFF`, radius `24px`, same outer shadow without blur. Use for tables, long lists, modal content, QR code tiles, and scanner verification cards.
- **Tinted cards**: `.card-tint-lavender`, `.card-tint-mint`, `.card-tint-sky`, `.card-tint-peach` (soft gradient from tint to white, `24px` radius).

## 3. Typography, Radius & Spacing

- **Font**: `Poppins` (Latin subset only, `font-display: swap`).
- **Scale**: Page title `28/32px` semibold, section title `20/28px` semibold, body `15/24px`, small `13/20px`. Nothing under `13px`.
- **Radii**: Cards `24px`, buttons and inputs `14px`, pills `9999px`.
- **Layout**: `4/8px` spacing grid; `16px` mobile / `32px` desktop page padding; max content width `1200px`.

## 4. Shared UI Kit (`client/src/components/ui/`)

- `Button`: variants `primary`, `secondary`, `ghost`, `danger` (`#B91C1C`), `success` (`#15803D`). `44px` minimum height (`56px` for guard verification actions), `active:scale(0.98)`, `2px #6C32E1` focus ring with `2px` offset.
- `Input`: label above, `rgba(255, 255, 255, 0.82)` background, `14px` radius, purple focus ring, inline error with `AlertCircle` icon (`#B91C1C`), optional `helperText`.
- `Modal`: `.solid` white dialog, `24px` radius, Escape and backdrop dismissal.
- `Table`: `.solid` container on desktop; stacks into labeled cards via `td[data-label]` below `640px`.
- `StatusBadge`: pill with colored dot + text (never color alone):
  - `GENERATED`: `#1D4ED8` on `#E0ECFF` (5.62:1)
  - `OUT`: `#92400E` on `#FFF1D6` (6.35:1)
  - `OVERDUE`: `#B91C1C` on `#FFE0E0` (5.23:1)
  - `RETURNED`: `#166534` on `#DCF5E6` (6.20:1)
  - `EXPIRED`: `#475569` on `#ECEDF3` (6.49:1)
  - `CANCELLED`: `#526077` on `#ECEDF3` with dashed border (5.45:1)
- `Loader` & `Skeleton`: purple spinner and `translateX` shimmer skeleton.

## 5. Navigation & Motion

- **Desktop (`>= 1024px`)**: slim glass top bar (`Navbar`) + floating glass `Sidebar` on the left (active item is a white pill with a `#6C32E1` icon).
- **Mobile (`< 1024px`)**: slim glass top bar + fixed glass bottom tab bar (`<= 5` items with labels, `env(safe-area-inset-bottom)` padding, content padded at bottom).
- **Motion**: `150–200ms ease-out` on `transform`, `opacity`, `background-color`, `border-color`, `box-shadow`. Hover lift (`translateY(-2px)`) only inside `@media (hover: hover) and (pointer: fine)`. Disabled under `prefers-reduced-motion: reduce`.

## 6. Do & Don't

- **Do** use `.solid` white surfaces for tables, modals, QR tiles (`>= 220px` with `16px` padding, no blur/opacity/rotation), and scanner result cards.
- **Do** keep touch targets `>= 44px` and text contrast `>= 4.5:1`.
- **Don't** stack more than two `backdrop-filter` layers per screen or apply blur to every table row.
- **Don't** animate `backdrop-filter`, `width`, `height`, `top`, or `left`.
- **Don't** add dependencies, new features, or change API/state/routing behavior during UI work.

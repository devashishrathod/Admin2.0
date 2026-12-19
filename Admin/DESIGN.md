# Trydood Admin — Design Guide

How the admin panel looks, and how to build a new screen so it looks like the rest.
Read this before you add a page, a card, a form or a modal. Every rule here comes
from code that already exists. When in doubt, copy the nearest existing screen.

Paths are relative to `Admin/`.

---

## 1. The six rules

1. **Accent = `emerald-*` (and `teal-*`), never a hex colour.** Settings → Appearance → Theme Color
   recolours every `emerald-*` / `teal-*` class app-wide (green, violet, blue, rose …).
   A hex or `green-*` / `indigo-*` class will not follow the theme.
2. **Everything has a dark pair.** Dark mode is class-based (`.dark` on `<html>`), so every
   colour class needs its `dark:` partner (`bg-white dark:bg-neutral-900`, `text-neutral-900 dark:text-neutral-50`).
3. **Compact and professional.** 13–14px body text, 40px inputs and buttons, `rounded-2xl` cards,
   short headers. No big gradient heroes, no oversized cards, no extra left sidebar inside a feature.
4. **Reuse before you build.** There is already a loader, empty state, table, KPI tile, toggle,
   confirm modal and status badge (section 7). A new one needs a reason.
5. **The app capitalises every word.** `index.css` sets `text-transform: capitalize` on `body`.
   Put `normal-case` on sentences, emails, IDs, codes and URLs.
6. **Never fetch in a component.** API calls live in `services/`, cached reads in `queries/`
   (section 10).

---

## 2. Colour

### Accent (follows the theme)

| Use | Classes |
|---|---|
| Primary button (pages) | `bg-emerald-400 text-neutral-950 hover:bg-emerald-300` |
| Primary button (onboarding wizard) | `bg-emerald-700 text-white hover:bg-emerald-800`, via `PrimaryButton` |
| Links, active text | `text-emerald-700 dark:text-emerald-400` |
| Focus ring | `focus:border-emerald-600 focus:ring-[3px] focus:ring-emerald-600/15` |
| Selected / active surface | `bg-emerald-400/10 ring-1 ring-emerald-400/30` |
| Success / done | `text-emerald-600 dark:text-emerald-400`, `bg-emerald-500` dots and bars |

How it works: `constants/backgroundThemes.js` lists the presets. `context/ThemeContext.jsx`
writes `data-bg` and `--accent-h` / `--accent-c` onto `<html>`. `index.css` rebuilds
`--color-emerald-*` and `--color-teal-*` from them, so every Tailwind emerald and teal class
changes colour. The default green preset sets nothing.

### Neutrals (text and surfaces)

Use `neutral-*` (not `gray-*`, not `slate-*`).

| Role | Light | Dark |
|---|---|---|
| Heading text | `text-neutral-900` | `dark:text-neutral-50` |
| Body text | `text-neutral-700` | `dark:text-neutral-300` |
| Muted / hints | `text-neutral-500` | (same, or `dark:text-neutral-400`) |
| Placeholder / disabled | `text-neutral-400` | `dark:text-neutral-500` |
| Card surface | `bg-white` | `dark:bg-neutral-900` |
| Inner tile / input | `bg-neutral-50` | `dark:bg-neutral-950` |
| Borders | `border-neutral-200` | `dark:border-neutral-800` |

### Meaning colours (fixed, do not follow the theme)

| Meaning | Tint (chip / icon square) | Text |
|---|---|---|
| Success | `bg-emerald-400/10` | `text-emerald-600 dark:text-emerald-400` |
| Warning / pending / optional | `bg-amber-400/10` | `text-amber-600 dark:text-amber-400` |
| Error / missing / danger | `bg-red-500/10` | `text-red-600 dark:text-red-400` |
| Info | `bg-sky-400/10` | `text-sky-600 dark:text-sky-400` |
| Dummy / special | `bg-violet-400/10` | `text-violet-600 dark:text-violet-400` |
| Neutral | `bg-neutral-200/70 dark:bg-neutral-800` | `text-neutral-500 dark:text-neutral-400` |

This map already exists as `tints` in `features/brand/BrandDetails/components/bentoStyles.js`.
Import it instead of retyping it.

### Page background

Do not set a page background. `components/layout/Layout.jsx` draws it: a soft gradient with
blurred glows, recoloured by the theme. Pages sit on top of it.

---

## 3. Typography

- **Font:** Plus Jakarta Sans (`font-sans`, the default). DM Serif Display (`font-display`) only for rare decorative headings.
- **Root size scales with the screen:** `font-size: clamp(14px, 10px + 0.3125vw, 16px)`. Tailwind sizes are in rem,
  so the whole app grows a little on big monitors. Most screens use px sizes like `text-[13px]` for exact control.

| Element | Classes |
|---|---|
| Page title | `text-xl sm:text-2xl font-semibold tracking-tight` |
| Page subtitle | `mt-1 text-[13px] text-neutral-500` |
| Screen / modal title | `text-[16px]`–`text-[18px] font-semibold` |
| Card title | `text-[13.5px] font-bold` (+ subtitle `text-[11px] text-neutral-500`) |
| Body | `text-[13px]`–`text-[14px]` |
| Small / meta | `text-[11.5px]`–`text-[12.5px]` |
| Section label | `text-[10px]`–`text-[11.5px] font-semibold uppercase tracking-wider text-neutral-500` |
| Numbers in stats | `tabular-nums` |
| IDs, codes, account numbers | `font-mono` + `normal-case` |

---

## 4. Layout

- **Shell:** `components/layout/Layout.jsx` = sidebar + header + `<main>`. Only `<main>` scrolls. It is also the route guard.
- **Page wrapper:** `mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8`
- **Page header:** title + subtitle on the left, the main action on the right:
  `mb-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between`
- **Grids:** `grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3` for cards. Cards in a row share one height
  (the default grid stretch). Panels that open on a card float over it, so they never stretch a row.
- **Spacing:** `gap-3`/`gap-4` inside cards, `gap-4`/`gap-5` between cards, `mb-5` under a page header.
- **Responsive:** every screen must work at phone width with no sideways page scroll. Wide tables scroll inside
  their own wrapper (`.no-scrollbar`). Two-column layouts stack below `lg`.
- **Split layout for checks:** input on the left, result on the right (bank and PAN verify screens).

---

## 5. Surfaces (cards)

### Glass cards (pages)

A card written as `bg-white shadow-[0_1px_3px_rgba(15,23,42,0.06)]` inside `<main>` automatically
becomes frosted glass (rule in `index.css`). Opt out with `no-glass`. Cards inside `.fixed` overlays
(modals) stay solid.

For detail pages use the shared recipes in `features/brand/BrandDetails/components/bentoStyles.js`:

| Export | Use |
|---|---|
| `glassClass` | Base glass card |
| `cardClass` | Glass card that fills its grid cell (`h-full p-5`) |
| `heroClass` | The one emerald highlight card of a tab |
| `innerTile` | Tile inside a card |
| `tints` | Icon square / chip colours (section 2) |

Card header: `CardHeader` from `features/brand/BrandDetails/components/Bento.jsx`, with a tinted
icon square, title, subtitle and an optional action on the right. Copy-to-clipboard: `CopyButton` from the same file.

### Radius scale

| Radius | Where |
|---|---|
| `rounded-3xl` | Page-level cards, modals |
| `rounded-2xl` | Cards, list cards, tiles |
| `rounded-xl` | Inner tiles, inputs and buttons on pages |
| `rounded-lg` | Inputs and buttons in the onboarding wizard, small controls |
| `rounded-full` | Chips, badges, icon buttons, toggles |

### Shadows

Soft only: `shadow-[0_2px_10px_rgba(15,23,42,0.04)]` at rest, `hover:shadow-[0_12px_32px_rgba(15,23,42,0.10)]`
with `hover:-translate-y-0.5` on clickable cards. Modals: `shadow-2xl`.

---

## 6. Controls

### Buttons

| Kind | Classes |
|---|---|
| Primary | `rounded-xl bg-emerald-400 px-4 py-2.5 text-[13px] font-semibold text-neutral-950 hover:bg-emerald-300 disabled:cursor-not-allowed disabled:opacity-40` |
| Secondary | `rounded-xl border border-neutral-200 px-4 py-2.5 text-[13px] font-medium text-neutral-700 hover:border-neutral-300 dark:border-neutral-800 dark:text-neutral-300` |
| Danger | `rounded-xl bg-red-600 px-4 py-2.5 text-[13px] font-semibold text-white hover:bg-red-700` |
| Icon only | `flex h-8 w-8 items-center justify-center rounded-full text-neutral-500 hover:bg-neutral-100 dark:hover:bg-neutral-800`, always with `aria-label` |
| Busy | Lucide `Loader2` `animate-spin` before the label, button disabled |

The onboarding wizard has its own set in `features/onboarding/ui.jsx`: `PrimaryButton`
(`tone="green" | "dark"`), `SecondaryButton`, `StepFooter`. Use those inside the wizard.

### Inputs

- Page forms: `w-full rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-2.5 text-[13.5px] focus:border-emerald-400/50 focus:outline-none dark:border-neutral-800 dark:bg-neutral-950`
- Onboarding wizard: `inputCls` from `features/onboarding/ui.jsx` (40px high, emerald focus ring).
- Label above (`text-[12px]`–`text-[13px] font-medium`), hint below (`text-[11px]`–`text-[12px] text-neutral-500`),
  error below in `text-red-600 dark:text-red-400`. Mark optional fields with a small grey "Optional", not required ones with `*`.
- `inputCls` already has `w-full`. Do not add a fixed width on top of it. Put the input in a grid cell or a sized wrapper.
- Prefix icons and text (`Mail`, `+91`): absolute icon inside a `relative` wrapper, input padded `pl-9`.
- Image pickers show the picked image as a preview, not just the file name.

### Toggles, tabs, chips

- On/off status: `components/common/ToggleSwitch.jsx`. Confirm before it fires (`ConfirmActionModal`).
- Tabs: pill group `inline-flex rounded-xl bg-neutral-100 p-1`, active item `bg-white shadow-sm`.
- Chips: `rounded-full px-2.5 py-0.5 text-[11px] font-semibold` plus a `tints` colour.

---

## 7. Shared components — use these

| Need | Component | Notes |
|---|---|---|
| Loading | `components/common/Loader.jsx` | `variant="section"` (default) · `"page"` · `"inline"` |
| Nothing to show / not found | `components/common/EmptyState.jsx` | Preset icons; optional action button |
| Data table | `components/common/Table.jsx` | `columns=[{ key, label, render }]`; `StatusBadge` export |
| KPI row above a list | `components/common/StatTile.jsx` | `onClick` + `active` to use it as a filter |
| Value or "Not provided" | `components/common/ValueOr.jsx` | Never show a bare "—"; texts in `utils/helpers.js` `MISSING` |
| Status switch | `components/common/ToggleSwitch.jsx` | `disabled` + `title` to explain a lock |
| "Are you sure?" | `components/common/ConfirmActionModal.jsx` | For actions that need no typed reason |
| Modal with title | `Modal`, `ModalActions` in `features/brand/BrandAdminExtras.jsx` | Browser Back closes it |
| Date range | `components/common/DateRangeFilter.jsx` | |
| Dropdown | `components/common/SelectDropdown.jsx` | |
| Bulk actions | `components/common/BulkSelectBar.jsx`, `BulkActionModal.jsx` | |
| Charts / overview | `components/common/Overview.jsx`, `FinanceOverviewParts.jsx` | KPI, bars, donut, ranked list |
| Card header, copy button | `features/brand/BrandDetails/components/Bento.jsx` | |
| Wizard kit | `features/onboarding/ui.jsx` | `ScreenShell`, `Section`, `Field`, `Note`, `StatusBadge`, `KeyValue`, `FileDrop`, `RadioCard` |

`components/ui/Button.jsx`, `Modal.jsx` and `Input.jsx` are empty files. Don't import them.

---

## 8. States every screen needs

- **Loading:** `Loader`, never a blank area.
- **Empty:** `EmptyState` with what to do next.
- **Error:** the server's message in red under the action, or `Note tone="error"` in the wizard. Read errors
  with `lib/apiError.js` and branch on `err.code` (e.g. `DOCUMENT_IN_USE`), never on message text.
  Readable texts per code live in `features/onboarding/onboardingFlow.js` (`errorText`).
- **Busy:** disable the button and show the spinner, so it can't be sent twice.
- **Locked / read-only:** keep the control visible but disabled, with the reason in `title` or a muted note.
- **Paid checks** (PAN, GST, bank): say it's a paid call next to the button.

---

## 9. Modals, popovers, overlays

- Render into `document.body` with `createPortal`. Backdrop: `fixed inset-0 z-[100] bg-black/40 p-4 backdrop-blur-sm`
  (`bg-black/80` for image and video viewers).
- Panel: `rounded-2xl`/`rounded-3xl bg-white dark:bg-neutral-900 shadow-2xl`, `max-w-sm`–`max-w-md` for forms.
- Closes on ✕, Esc and a backdrop click, but never while a save is running.
- Browser Back should close the top layer: `lib/useBackLayer.js` (the shared `Modal` already does this).
- Destructive actions (delete, revoke, deactivate) always confirm first and say what is lost.
- Popovers on a card (`role="button"` spans when the card itself is a button): absolutely positioned, `z-30`,
  close on outside click and Esc, `stopPropagation` so the card doesn't open.

---

## 10. Data (how a screen gets its data)

```
features/<feature>/
  services/<x>Api.js      axios calls only (auth token, session handling, ApiError)
  queries/<x>Queries.js   useQuery hooks with keys from lib/query/queryKeys.js
  <Screen>.jsx            uses the hooks, never calls axios itself
```

- Every successful POST / PUT / PATCH / DELETE invalidates its resource's cache on its own
  (`lib/query/invalidateAfterWrite.js`), so lists refresh after a save. Call `refetch()` only
  when the UI must wait for fresh data before it moves on.
- Admin calls on a brand pass `brandId` (query `?brandId=` on onboarding routes, body on the older ones).
- Check `src/docs/` (super admin and vendor API docs, Postman collections) before you wire a call.

---

## 11. Icons, images, motion

- **Icons:** `lucide-react` only. Sizes: 11–13 in chips and meta rows, 14–16 in buttons, 15 in a card's icon square, 17–22 for empty states.
- **Images:** `object-cover` in fixed boxes. Covers keep their shape (16:6 / 21:9) and stay small. Offer a
  👁 "view" button that opens the full image instead of making the box bigger.
- **Motion:** short `transition-colors` / `transition-transform duration-200`. Respect `prefers-reduced-motion`
  for anything that loops.

---

## 12. Accessibility

- Icon-only buttons need `aria-label` (and a `title` tooltip).
- Expand / collapse controls set `aria-expanded`. Collapsible sections start closed unless the user needs them open.
- Modals: `role="dialog"`, `aria-modal="true"`, a labelled title.
- Never put a `<button>` inside a `<button>`. Use `<span role="button" tabIndex={0}>` with Enter and Space handling.
- Text on tints must stay readable in both themes. Check light and dark before you ship.

---

## 13. Matching the vendor panel

Onboarding screens copy the vendor panel (`Trydood2.0/VenderPanel/src/features/onboarding-v2`)
where the same step exists: showcase albums, outlet location search, partnership deed. Port the
behaviour and layout, but keep the admin's `neutral-*` palette, sizes and shared components, and
the admin APIs (`brandId`). Constants copied from the vendor panel say where they came from in a comment.

---

## 14. Checklist for a new feature

- [ ] Page wrapper and header pattern from section 4
- [ ] Only `emerald-*` / `teal-*` for accent, `neutral-*` for the rest, a `dark:` pair on every colour
- [ ] `normal-case` on sentences, emails, IDs, codes
- [ ] Loading, empty, error, busy and disabled states (section 8)
- [ ] Shared components from section 7 instead of new ones
- [ ] `services/` + `queries/` for data, errors read by `err.code`
- [ ] Modals in a portal, close on Esc / ✕ / backdrop / Back, confirm before destructive actions
- [ ] Works at phone width, no sideways scroll
- [ ] Checked in light and dark, and with one non-green theme colour (Settings → Appearance)
- [ ] `npx eslint` on the changed files and `npx vite build` pass

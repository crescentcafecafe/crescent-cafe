# DESIGN.md: Crescent Cafe

Token, rule and reason live together here. The CSS tokens are in `src/app/globals.css` (see the blocks marked "Design tokens" and "v6").

## Mission
Make ordering from a neighbourhood cafe feel as easy as a big food app, and make running the cafe from a phone feel calm. Remove complexity before adding style: show less, then make it look good.

## Brand
Crescent Cafe is a local place, so the interface is warm and flat, and the food and the cafe's own logo carry the colour. One accent (gold) for the main action. No gradients, glow, shader or looping decoration. Real photographs of the cafe's food are the best decoration; when a photo is missing we show a plain lettered tile, never a photo of a different dish.

## Foundations
| Token | Value | Reason |
|---|---|---|
| Ink | `#23170f` (warm near-black, never `#000`) | Text, hairlines and the active chip |
| Cream | `#fffaf0` | One flat page ground |
| Gold | `#e9a91c` / deep `#c9860b` | The primary button only, plus the focus accent `--action #7a4d05` (7:1 on cream) |
| Muted | `#6b6258` | Labels and meta. 5.3:1 on cream (was 4.4:1) |
| Spacing | 4, 8, 12, 16, 24, 32, 48 (`--s-1` to `--s-7`) | One scale for every margin, gap and padding |
| Radius | 12 / 16 / 20 / pill (`--r-sm/md/lg/pill`) | One radius family |
| Hairline | `1px solid #eadfcd` | The only border style |
| Type | Inter for UI, Georgia for headings | Two families, no font download |
| Body text | 16px minimum for anything people read; labels 13px; nothing smaller than 13px | Readable on a phone in a kitchen |
| Motion | 90ms press, 120-150ms hover, 220ms sheet, ease `cubic-bezier(.2,.8,.2,1)` | Only transform, opacity and colour move. No bounce |

## Components (one recipe each)
- **Button.** One filled style (`.gold-button`), one outline (`.outline-button`), one small (`.small-button`). Minimum height 44px on phones. Hover steps the colour, press scales to 0.98.
- **Card.** White, hairline border, 16-20px radius. A linked card lifts 2px on hover and its photo zooms to 1.03 inside the frame. Only on devices with a real pointer.
- **Field.** Label above, optional fields say "optional", hint below, error below in red with an icon. Never rely on a required star. Errors appear next to the field and, when there are two or more, in a "There is a problem" summary that links to each field.
- **Chip.** 44px pill. Active chip is ink-filled. Used for categories, filters and report periods.
- **Sheet.** Bottom sheet on phones, centred dialog from 760px. Sticky action bar. Escape closes, focus is trapped and returned.
- **Switch.** For on/off facts such as "Sold out today". One tap, no confirm.
- **Skeleton.** Same size as the content it replaces, shown only after 200ms, flat grey when the person prefers reduced motion.
- **Status.** Customers see a headline and at most five steps. Staff see the detailed status. See `src/lib/order-status.ts`.

## Rules
1. One main action per screen. The sticky bar at the bottom holds it (cart bar, checkout bar, save bar).
2. A disabled button always has a reason next to it. Prefer an enabled button that explains the problem.
3. Plain words. No backend, server, payload, env var or id fragments on screen.
4. Sentence case. No tracked capitals. Curly quotes in copy.
5. Reserve space for images (4:3 frames) so nothing jumps when they load.
6. Touch targets 44px (iOS) to 48px (Android) with at least 8px between them.
7. Contrast 4.5:1 or better for text. Visible focus ring on everything that can be tapped.
8. Respect `prefers-reduced-motion`. Content is complete without any motion.

## Accessibility (WCAG 2.2 AA)
Labels tied to inputs; `aria-live` for status; `aria-busy` on skeleton regions; keyboard reachable sheets and chips; skip link; focus returns to the opener when a sheet closes.

## Sources used
Guidance from the design repos supplied with this project: `taste-skill` (one system, flat place pages, hover layer, type and contrast rules), `ui-ux-pro-max-skill` (touch spacing, skeletons and content jumping, error summary, empty states) and the `DESIGN.md` format from `awesome-claude-design` and `design-md-chrome`. We did not use landing-page effects, shader scenes or a red palette: this is an ordering app for a cafe with its own brand.

---
name: WorkSync App
description: The authenticated WorkSync workspace, built as an open reference manual with a coloured divider tab for every section.
colors:
  chrome-yellow: 'oklch(0.845 0.165 88)'
  chrome-yellow-hover: 'oklch(0.875 0.145 89)'
  yellow-selection: 'oklch(0.91 0.115 90)'
  yellow-tint: 'oklch(0.945 0.075 92)'
  yellow-wash: 'oklch(0.975 0.035 92)'
  yellow-rule: 'oklch(0.77 0.16 82)'
  yellow-ink: 'oklch(0.28 0.055 55)'
  tab-orange: 'oklch(0.68 0.18 45)'
  tab-grass: 'oklch(0.6 0.145 145)'
  tab-ultramarine: 'oklch(0.5 0.2 266)'
  tab-violet: 'oklch(0.53 0.17 300)'
  tab-sienna: 'oklch(0.5 0.12 42)'
  vermilion: 'oklch(0.58 0.2 30)'
  milk-acetate: 'oklch(0.978 0.005 90)'
  stock-muted: 'oklch(0.945 0.009 86)'
  leaf-white: 'oklch(0.997 0.002 90)'
  divider-board: 'oklch(0.925 0.011 84)'
  hairline: 'oklch(0.83 0.012 82)'
  ink-rule: 'oklch(0.24 0.01 80)'
  ink: 'oklch(0.2 0.01 80)'
  text-body: 'oklch(0.31 0.01 80)'
  text-muted: 'oklch(0.46 0.012 78)'
  on-ink: 'oklch(0.985 0.004 90)'
  tone-info-bg: 'oklch(0.955 0.015 225)'
  tone-info-border: 'oklch(0.8 0.04 225)'
  tone-info-text: 'oklch(0.4 0.07 225)'
  tone-success-bg: 'oklch(0.955 0.035 118)'
  tone-success-border: 'oklch(0.8 0.08 118)'
  tone-success-text: 'oklch(0.4 0.09 118)'
  tone-warning-bg: 'oklch(0.955 0.065 90)'
  tone-warning-border: 'oklch(0.82 0.13 88)'
  tone-warning-text: 'oklch(0.42 0.1 70)'
  tone-danger-bg: 'oklch(0.955 0.03 30)'
  tone-danger-border: 'oklch(0.82 0.09 30)'
  tone-danger-text: 'oklch(0.47 0.18 30)'
typography:
  display:
    fontFamily: "'Archivo Variable', ui-sans-serif, system-ui, 'Segoe UI', sans-serif"
    fontSize: '44px (page titles; 56px from 640px up)'
    fontWeight: 800
    lineHeight: 0.92
    letterSpacing: '-0.005em'
    fontVariation: "'wdth' 72"
  headline:
    fontFamily: "'Archivo Variable', ui-sans-serif, system-ui, sans-serif"
    fontSize: '26px'
    fontWeight: 800
    lineHeight: 0.92
    letterSpacing: '-0.005em'
    fontVariation: "'wdth' 72"
  title:
    fontFamily: "'Archivo Variable', ui-sans-serif, system-ui, sans-serif"
    fontSize: '13px'
    fontWeight: 650
    letterSpacing: '0.06em'
    fontVariation: "'wdth' 84"
  label:
    fontFamily: "'Archivo Variable', ui-sans-serif, system-ui, sans-serif"
    fontSize: '11.5px'
    fontWeight: 650
    lineHeight: 1.4
    letterSpacing: '0.06em'
    fontVariation: "'wdth' 84"
  body:
    fontFamily: "'Archivo Variable', ui-sans-serif, system-ui, 'Segoe UI', sans-serif"
    fontSize: '14px'
    fontWeight: 400
    lineHeight: 1.5
  reading:
    fontFamily: "'EB Garamond Variable', Garamond, 'Times New Roman', serif"
    fontSize: '17px'
    fontWeight: 400
    lineHeight: 1.55
  data:
    fontFamily: "'Red Hat Mono Variable', ui-monospace, 'Cascadia Mono', Consolas, monospace"
    fontSize: '11.5px'
    fontWeight: 500
    letterSpacing: '0'
    fontFeature: "'tnum' 1"
rounded:
  bar: '1px'
  stamp: '2px'
  chip: '3px'
  control: '0.25rem'
  card: '0.375rem'
spacing:
  xs: '4px'
  sm: '8px'
  md: '12px'
  lg: '16px'
  xl: '20px'
  2xl: '24px'
  3xl: '32px'
  header-height: '3.75rem'
  sidebar-width: '15.5rem'
  tab-rail-width: '2.75rem'
components:
  button-primary:
    backgroundColor: '{colors.chrome-yellow}'
    textColor: '{colors.ink}'
    typography: '{typography.label}'
    rounded: '{rounded.control}'
    padding: '0 16px'
    height: '44px'
  button-primary-hover:
    backgroundColor: '{colors.chrome-yellow-hover}'
    textColor: '{colors.ink}'
  button-primary-disabled:
    backgroundColor: '{colors.stock-muted}'
    textColor: '{colors.text-muted}'
  button-secondary:
    backgroundColor: '{colors.leaf-white}'
    textColor: '{colors.ink}'
    typography: '{typography.label}'
    rounded: '{rounded.control}'
    padding: '0 16px'
    height: '44px'
  button-secondary-hover:
    backgroundColor: '{colors.ink}'
    textColor: '{colors.on-ink}'
  button-ghost:
    textColor: '{colors.text-body}'
    rounded: '{rounded.control}'
    padding: '0 16px'
    height: '44px'
  button-ghost-hover:
    backgroundColor: '{colors.stock-muted}'
    textColor: '{colors.ink}'
  button-danger:
    backgroundColor: '{colors.vermilion}'
    textColor: '{colors.leaf-white}'
    rounded: '{rounded.control}'
    padding: '0 16px'
    height: '44px'
  button-sm:
    padding: '0 12px'
    height: '32px'
  input-field:
    backgroundColor: '{colors.leaf-white}'
    textColor: '{colors.ink}'
    typography: '{typography.body}'
    rounded: '{rounded.control}'
    padding: '10px 12px'
  input-field-focus:
    backgroundColor: '{colors.yellow-wash}'
    textColor: '{colors.ink}'
  card-leaf:
    backgroundColor: '{colors.leaf-white}'
    rounded: '{rounded.card}'
    padding: '20px'
  card-leaf-header:
    typography: '{typography.title}'
    padding: '14px 20px'
  badge-stamp:
    backgroundColor: '{colors.leaf-white}'
    textColor: '{colors.text-body}'
    typography: '{typography.label}'
    rounded: '{rounded.stamp}'
    padding: '1px 6px'
  priority-urgent:
    backgroundColor: '{colors.ink}'
    textColor: '{colors.on-ink}'
    rounded: '{rounded.stamp}'
  priority-high:
    backgroundColor: '{colors.divider-board}'
    textColor: '{colors.ink}'
    rounded: '{rounded.stamp}'
  priority-low:
    textColor: '{colors.text-muted}'
    rounded: '{rounded.stamp}'
  nav-index-link:
    textColor: '{colors.text-body}'
    typography: '{typography.label}'
    rounded: '{rounded.control}'
    height: '40px'
  nav-index-link-hover:
    backgroundColor: '{colors.leaf-white}'
    textColor: '{colors.ink}'
  avatar:
    typography: '{typography.label}'
    rounded: '{rounded.chip}'
    size: '32px'
  tooltip:
    backgroundColor: '{colors.ink}'
    textColor: '{colors.on-ink}'
    rounded: '{rounded.chip}'
    padding: '6px 10px'
  kbd:
    backgroundColor: '{colors.stock-muted}'
    textColor: '{colors.text-body}'
    typography: '{typography.data}'
    rounded: '{rounded.chip}'
    height: '20px'
  menu-item-highlighted:
    backgroundColor: '{colors.ink}'
    textColor: '{colors.on-ink}'
    rounded: '{rounded.chip}'
    padding: '6px 8px'
---

# Design System: WorkSync App

## Overview

**Creative North Star: "The Reference Manual Tab Board"**

WorkSync is an open reference manual lying on a desk. The page is milk acetate; the work sits on white leaves, each with one hairline and one short shadow; the board under the leaves (sidebar, column wells, section heads) is divider stock. Every area of the product is a coloured divider tab, so a person knows where they are by colour before they read a word: Dashboard chrome yellow, Projects oxide orange, Docs grass, Analytics ultramarine, Members violet, Security sienna. The current section's hue runs as a band down the fore edge of the page and under the header rule, and tints the section heads on that page.

The system is typographic and ruled rather than decorated. Titles are condensed bold caps set tight, like the spine of a manual; controls, column heads and navigation use a slightly wider caps cut; long-form reading switches to a book serif; anything counted or keyed is set in mono. Rules carry the structure: ink rules (near-black) under headers and around raised tabs, hairlines between rows, dotted leaders on contents lines. Corners are small and near-square. Motion is a two-frame hinge, never a glide: leaves flip into place.

The app is light unless a person chooses otherwise, because it is used in daylight and projected in class. The dark theme is the same manual under a desk lamp: warm charcoal board, leaves one step lighter, paper-white ink, tab hues unchanged. The world explicitly refuses the default SaaS dashboard (white cards, one blue, icon tiles) and the dark neon dashboard.

**Key Characteristics:**

- One chrome-yellow action per region; every other control is ink on paper.
- Six section hues used for wayfinding only: the index, the fore-edge rail, the running head, section-tinted heads, empty-state seals.
- White leaves on a section board, one hairline plus a 1px-drop shadow each; no leaf inside a leaf.
- Archivo condensed caps for display and controls, EB Garamond for reading, Red Hat Mono for data.
- Small radii (0.25rem controls, 0.375rem leaves, 2px stamps).
- Two-frame hinge motion (90ms, steps(2)); press is a 1px drop.

## Colors

A warm paper-and-ink neutral system, one chrome-yellow action colour, six section divider hues, and a vermilion held back for errata.

### Primary

- **Chrome Yellow** (brand-400; also `--color-tab-yellow` and `--fill-primary`): the one primary action (`Button` primary, the skip link) and the Dashboard section's divider. Always carries ink text and an ink border; never white text.
- **Chrome Yellow, lifted** (brand-300): primary button hover only.
- **Yellow Rule** (brand-500): the 2px underline on text links and hovered list titles.
- **Yellow Wash** (brand-50): the field currently being written in (input focus fill, doc block focus at 60%) and the column well a dragged card is over. It marks "here, now", not an action.
- **Yellow Selection / Yellow Ink** (brand-200 / brand-900): `::selection` fill and text.

The full chrome-yellow ramp is `--color-brand-50` to `--color-brand-900` in `src/styles/globals.css`; 400 is the fill, 600 to 900 are inks that read on paper.

### Secondary: the section divider hues

Each is a `--color-tab-*` token and is mapped to a section in `src/components/shell/sections.ts`; `[data-section]` on the AppShell root sets `--section` and `--on-section` to the current one.

- **Oxide Orange** (tab-orange): Projects. Ink text on it. Also the fill of project key stamps on the dashboard contents.
- **Grass** (tab-grass): Docs. White text.
- **Ultramarine** (tab-ultramarine): Analytics. White text. Re-exported as `--color-accent-400/500` for legacy small markers.
- **Violet** (tab-violet): Members. White text.
- **Sienna** (tab-sienna): Security. White text.

`--board-section` is the board tinted 24% toward the current section hue (`color-mix(in oklch, ...)`); section heads on leaves and board-column heads sit on it.

### Tertiary

- **Vermilion** (vermilion): errata only. The danger button, the danger menu-item highlight, the invalid-field border, the required-field asterisk. It is held out of the tab set and never marks a section.

### Neutral

- **Milk Acetate** (`--surface`): the page and the sticky header.
- **Muted Stock** (`--surface-muted`): hover fill for rows and ghost controls; the disabled fill that replaces opacity.
- **Leaf White** (`--surface-raised`): every leaf, dialog, menu panel, input.
- **Divider Board** (`--board`): sidebar, board-column wells, skeletons, chart tracks, the HIGH priority stamp.
- **Hairline** (`--border-subtle`): the default border on every element (set globally in base), row dividers, dotted leaders.
- **Ink Rule** (`--border-strong`): header rule, raised tabs, active nav, dialog and menu borders, the page's fore edge.
- **Ink** (`--ink`, equal to `--text-strong`): headings, primary text, the focus ring in light mode, URGENT stamps, menu highlight, tooltips.
- **Body Ink** (`--text-body`): navigation, labels, descriptions, anything read to decide something.
- **Muted Ink** (`--text-muted`): metadata only (timestamps, counts beside icons, placeholders, group labels). Commented in source as 5.9:1 on leaf white.
- **On Ink** (`--on-ink`): text on solid ink fills.

### Status tones

`--tone-{info,success,warning,danger}-{bg,border,text}` triples, each pair checked against its own tint, shared by `Alert` and `Badge`. Info sits at hue 225 and success at 118, deliberately off grass (145) and ultramarine (266). A board column flagged terminal ("work here is finished") heads with `--tone-success-bg` instead of the section tint.

### Desk Lamp (dark theme)

`.dark` on `<html>` (Tailwind's `dark:` bound to it with `@custom-variant`) swaps surfaces to warm charcoal (`--board` 0.18, `--surface` 0.205, `--surface-muted` 0.235, `--surface-raised` 0.255, all hue 80), text to paper (0.96 / 0.87 / 0.74), `--border-strong` to near-white, the tone triples to dark-tint versions, and the focus ring to chrome yellow. Tab hues and the primary fill keep their identity.

### Named Rules

**The One Yellow Rule.** Chrome yellow fill is the one action in a region: never two primary buttons side by side. Every other button is ink on paper.

**The Hue Means Section Rule.** A section hue says "you are in this part of the manual" and nothing else. Status uses the `--tone-*` triples, which sit deliberately off the section hues, so a success never reads as "you are in Docs".

**The Vermilion Is Errata Rule.** Vermilion only ever means "this destroys something" or "this is wrong". It is not a tab, not a highlight, not a priority.

**The Substitution Rule.** Disabled states substitute muted stock and muted ink; they never drop opacity, which takes a filled label to roughly 2:1.

## Typography

**Display Font:** Archivo Variable at 72% width, weight 800, uppercase (with ui-sans-serif, system-ui, Segoe UI)
**Body Font:** Archivo Variable at normal width (same stack); EB Garamond Variable for long-form reading (with Garamond, Times New Roman)
**Label/Mono Font:** Archivo at 84% width, weight 650, caps for labels; Red Hat Mono Variable for data (with ui-monospace, Cascadia Mono, Consolas)

**Character:** One grotesque in three widths carries the whole interface, from spine-tight titles to plain UI text, so the condensed caps read as the manual's voice rather than a second typeface. Garamond appears only where someone sits and reads; mono only where something is counted or keyed.

### Hierarchy

- **Display** (800, 72% width, 44px rising to 56px at 640px+, line-height 0.92, -0.005em, uppercase): page titles (Projects, Docs, Analytics). The dashboard workspace title runs 48px to 64px; the auth title page uses 38px to 44px and its statement `clamp(3.5rem, 6.2vw, 6rem)`; the doc title field 40px to 48px; the wordmark 22px with 0.04em tracking.
- **Headline** (display treatment at 26px): dialog titles.
- **Title** (650, 84% width, 13px, 0.06em, uppercase): leaf section heads, card titles, board column heads, empty-state titles.
- **Label** (650, 84% width, 11.5px to 12.5px, 0.06em, uppercase): buttons (12.5px md, 11.5px sm, 13.5px lg), sidebar links (12.5px), running head and tabs (12px), form labels, badges, sidebar group labels, spec-caption terms (11.5px).
- **Body** (Archivo 400, 14px, line-height 1.5): the base set on `body`; task titles at 14px semibold, project names 16px semibold.
- **Reading** (EB Garamond, 17px, line-height 1.55): doc paragraphs and bullets, page summaries under titles, auth subtitles (16px to 19px), empty-state descriptions (15px).
- **Data** (Red Hat Mono, tabular numerals, 11.5px to 13px): task keys, counts, timestamps, due dates, keyboard shortcuts.

### Named Rules

**The Mono Is For Data Rule.** Red Hat Mono is used only for values that are keyed, counted or timed. Never for labels, headings or prose.

**The Caps Floor Rule.** Caps text never goes below 11.5px. The app is projected in classrooms, and condensed caps lose legibility faster than lowercase.

**The Reading Switch Rule.** Prose someone reads for more than a line is set in Garamond; UI text someone scans is Archivo. Doc headings stay in caps, not serif.

**The Sixteen-Pixel Input Rule.** Below 768px every input, select and textarea is 16px, so iOS never auto-zooms.

## Layout

The shell is an open manual with three bands on wide screens (1024px+): the index sidebar on the left (15.5rem, divider-board stock, ink rule on its right), the page in the centre, and the fore-edge tab rail on the right (2.75rem). The page's right edge is an ink rule with a short cast shadow (`3px 0 6px -4px`) so the divider tabs appear to step out from behind it. The sticky header is 3.75rem with an ink rule beneath and a 3px band of the section hue under that rule.

- **Page:** 16px side padding, 32px from 640px; 24px top, 40px bottom. Content columns cap at `max-w-6xl` (dashboard) or `max-w-5xl`; documents read at `max-w-3xl`.
- **Below 1024px:** the sidebar becomes an off-canvas overlay with a 45% ink scrim, focus trap, Escape to close; the fore-edge rail is hidden and the running head plus header band are the only section colour.
- **Below 640px:** the running head replaces the logo; search collapses to an icon button.
- **Dashboard:** a ruled header (title, Garamond greeting, a spec caption of real counts as a definition list), then two leaves side by side from 1280px (`1.15fr / 1fr`), then a full-width project contents leaf.
- **Board:** horizontally scrolling 18rem (w-72) column wells, 8px between cards.
- **Auth (title page):** the form leaf on divider board on the right (34rem column), the title page on the left with a contents index of divisions, and a decorative fore-edge rail. The form comes first in DOM order.
- **Rhythm:** Tailwind's 4px scale. 8px inside stacks, 12px between rows of a list, 20px inside leaves, 24px to 32px between leaves.

### Named Rules

**The Leaves On Board Rule.** Leaves lie on the board, side by side or stacked. A leaf never sits inside another leaf; inside a leaf, structure comes from rules and the section-tinted head.

**The Running Head Rule.** Every page states its section at every width: the running head swatch and name, plus the hue band under the header.

## Elevation & Depth

Depth is paper on a board: almost flat. A leaf sits a hair above its board with one short tight shadow; only things that float and will go away (dialogs, menus, popovers, the card being dragged) get a long shadow. Everything else separates by stock colour and rules.

### Shadow Vocabulary

- **Leaf** (`box-shadow: 0 1px 0 oklch(0.2 0.01 80 / 0.06), 0 2px 5px -3px oklch(0.2 0.01 80 / 0.22)`, `--shadow-soft`): every leaf and the active sidebar tab.
- **Lift** (`box-shadow: 0 1px 0 oklch(0.2 0.01 80 / 0.08), 0 22px 40px -20px oklch(0.2 0.01 80 / 0.4)`, `--shadow-lift`): dialogs, menu panels, select listboxes, popovers, the drag overlay (which also rotates 1deg).
- **Fore edge** (`box-shadow: 3px 0 6px -4px oklch(0.2 0.01 80 / 0.3)`): the page's right edge at 1024px+.
- **Scrim** (`oklch(0.2 0.01 80 / 0.45)`): behind dialogs and the mobile sidebar.

### Named Rules

**The Two Shadows Rule.** Resting things get the leaf shadow; floating, dismissible things get the lift. There is no third elevation.

## Shapes

Near-square, ruled, paper-cut. Controls (buttons, inputs, selects, icon buttons) are 0.25rem; leaves, dialogs, menu panels and column wells are 0.375rem. Stamps (badges, priority, project-key chips, the running-head swatch) are 2px. Chips (avatars, Kbd, menu rows, tooltips, sidebar tab glyphs) are 3px. Analytics bars are 1px. Tabs are rounded only on their outer edge: sidebar tabs on the left (the active one breaks through the sidebar's rule into the page), fore-edge tabs on the right. Avatars are square, not circles. Rules are 1px; ink rules for structure, hairlines for division, 2px dotted hairlines for contents leaders.

## Components

### Buttons

Manual-tab controls: condensed caps, a hairline of ink, near-square corners.

- **Shape:** 0.25rem corners; heights 32px (sm), 44px (md, default and icon), 48px (lg).
- **Primary:** chrome yellow fill, ink text, ink border. Hover lifts to brand-300.
- **Secondary:** leaf white with an ink rule; goes solid ink with paper text on hover, like the active tab.
- **Ghost:** transparent; hover gains a hairline and muted stock.
- **Danger:** vermilion fill, white text, ink border.
- **Link:** ink text with a 2px yellow-rule underline offset 4px; the underline turns ink on hover.
- **States:** press drops 1px (`translateY(1px)`), never scales. Transitions hinge (90ms, steps(2)). Disabled substitutes stock and muted ink. Loading keeps normal colours and swaps in a spinner.

### Badges (stamps)

- **Style:** boxed caps stamps, 11.5px, 2px corners, 1px border, like ACTIVE marks in a manual's margin. Tones: neutral, brand (solid ink — emphasis such as the role and "This device", never yellow), success, warning, danger (from the tone triples), and `plain` where the caller supplies everything.
- **Priority:** see Priority Is An Ink Ladder below.

### Cards / Containers (leaves)

- **Corner Style:** 0.375rem.
- **Background:** leaf white.
- **Shadow Strategy:** the leaf shadow; the lift only while dragging.
- **Border:** one hairline; task cards darken it to ink on hover ("picked out of the stack").
- **Internal Padding:** 20px body; heads 14px by 20px with a hairline under, or on dashboard leaves a section-tinted head (`--board-section`) with an ink rule under, 10px by 16px.
- **Board column wells:** divider-board stock, 0.375rem, hairline; section-tinted head with an ink rule; when a card is over the well it gains an ink ring and the yellow wash.

### Inputs / Fields

- **Style:** leaf white, hairline, 0.25rem, 10px by 12px, 14px Archivo. Labels sit above as 11.5px caps in body ink; required gets a vermilion asterisk.
- **Focus:** border goes ink with a 1px inset ink shadow (a 2px ink rule) and the fill takes the yellow wash (unchanged under the desk lamp).
- **Error / Disabled:** invalid is a vermilion border plus inset; the message sits under its own field in danger-tone text with `role="alert"`. Disabled is muted stock and muted ink. Password fields carry a show/hide toggle.
- **Select:** same chrome at 36px; listbox uses the menu panel.

### Navigation

- **Index (sidebar):** each entry is 40px, 12.5px caps, with a 24px divider-tab glyph in its section hue. The active entry becomes the tab: the whole row fills with the hue, takes an ink border and leaf shadow, and runs 1px through the sidebar's rule into the page. Active is marked by fill, break-through and border, so it survives greyscale. Hover is leaf white with a hairline.
- **Fore-edge rail (1024px+):** a 6px band of the current hue along the page edge, then one vertical-text tab per section stacked full height, ink-bordered, rounded on the outer corners; the current tab is pulled out 8px further. Every tab is a labelled link.
- **Running head:** a 16px swatch of the section hue with an ink border and the section name in 12px caps, at every width.
- **Tabs (in-page):** 12px caps; the active trigger is a raised paper tab with an ink border open at the bottom.
- **Menus:** leaf-white panel, ink border, lift shadow; rows highlight as solid ink with paper text (vermilion for destructive rows).

### Priority Is An Ink Ladder (signature)

Priority is never colour-coded. LOW is a hairline stamp in muted ink; MEDIUM an ink-rule stamp; HIGH an ink-rule stamp on board stock at weight 750; URGENT solid ink with paper text. Each carries a chevron (down, equal, up, double up) so the level survives any colour perception. The analytics priority bars follow the same ladder (hairline, 45% ink, 72% ink, ink).

### Contents Lines (signature)

Lists that index things are set like a manual's contents page: a stamp or key, the name, a 2px dotted hairline leader that fills the gap, and the count where a page number would be. Used for the dashboard project index and the auth title page's division list.

### Empty State Seal

A 44px square seal in the current section hue with an ink border and the icon in `--on-section`, a 13px caps title, a Garamond description, and at most one primary action plus one secondary.

### Avatars

Square (3px corners), initials in caps, tinted deterministically from the six tab hues so a person is the same colour everywhere.

## Do's and Don'ts

### Do:

- **Do** keep exactly one chrome-yellow button per region, with ink text and an ink border.
- **Do** read section colour from `--section` / `--on-section` (set by `[data-section]`), never hard-code a hue for "this page".
- **Do** use the `--tone-*` triples for status and pair every tone with an icon or word.
- **Do** set titles in the display caps (44px / 56px for page titles) and controls in 84%-width caps at 11.5px or larger.
- **Do** set prose in EB Garamond at 17px / 1.55 and keyed or counted values in Red Hat Mono with tabular numerals.
- **Do** build containers as leaves: leaf white, one hairline, the leaf shadow, 0.375rem.
- **Do** hinge every state change: 90ms, `steps(2, end)`; dialogs hinge in from the top edge over 120ms.
- **Do** keep the focus ring: 2px solid `--focus`, offset 2px (ink by day, yellow under the desk lamp).
- **Do** keep mobile inputs at 16px.
- **Do** mark disabled by substituting stock and muted ink.

### Don't:

- **Don't** put two yellow actions side by side or use chrome yellow as decoration.
- **Don't** use a section hue to mean a status, or a status tone to mean a section.
- **Don't** use vermilion for anything except destruction and errors.
- **Don't** colour-code priority; it is an ink ladder.
- **Don't** use Tailwind's default palette (`rose-*`, `sky-*`, `blue-*` and so on) for interface colour.
- **Don't** nest a leaf inside a leaf.
- **Don't** use mono for labels or prose.
- **Don't** set caps below 11.5px.
- **Don't** ease, glide, scale or bounce; the press is a 1px drop.
- **Don't** remove the focus outline without an equal-weight substitute. The only two in the system are the field's 2px ink rule and the menu row's solid ink highlight.
- **Don't** lower opacity to show disabled.
- **Don't** use round avatars or pill shapes; corners stay at 3px or below for chips and stamps.

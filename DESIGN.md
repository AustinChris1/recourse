---
name: Recourse
description: Open source's front door for AI agents, drawn as one seal-red line that leaves and comes home.
colors:
  ink: "#101318"
  ink-2: "#161a21"
  ink-3: "#1e232c"
  line: "#2a303b"
  paper: "#f4f5f2"
  seal: "#e4572e"
  seal-soft: "#f08a6c"
  mute: "#a3a9b3"
  mute-ink: "#5b616b"
typography:
  display:
    fontFamily: "Bricolage Grotesque Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(2.4rem, 6.2vw, 5.5rem)"
    fontWeight: 700
    lineHeight: 0.93
    letterSpacing: "-0.035em"
  headline:
    fontFamily: "Bricolage Grotesque Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(2.1rem, 4.4vw, 3.8rem)"
    fontWeight: 700
    lineHeight: 0.98
    letterSpacing: "-0.03em"
  title:
    fontFamily: "Bricolage Grotesque Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "clamp(1.35rem, 2.2vw, 1.9rem)"
    fontWeight: 600
    lineHeight: 1.08
    letterSpacing: "-0.02em"
  body:
    fontFamily: "Bricolage Grotesque Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.625
  label:
    fontFamily: "Bricolage Grotesque Variable, ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.33
  data:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: "1.25rem"
    fontWeight: 400
    lineHeight: 1.4
    fontFeature: "tnum"
  code:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: "0.78rem"
    fontWeight: 400
    lineHeight: 1.5
rounded:
  sm: "4px"
  lg: "8px"
  xl: "12px"
  2xl: "16px"
  3xl: "24px"
  full: "9999px"
spacing:
  xs: "8px"
  sm: "12px"
  md: "24px"
  lg: "48px"
  xl: "112px"
  2xl: "144px"
components:
  button-primary:
    backgroundColor: "{colors.seal}"
    textColor: "{colors.ink}"
    rounded: "{rounded.xl}"
    padding: "14px 24px"
  button-primary-hover:
    backgroundColor: "{colors.seal-soft}"
    textColor: "{colors.ink}"
  button-ghost:
    textColor: "{colors.paper}"
    rounded: "{rounded.xl}"
    padding: "14px 24px"
  nav-live:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "8px 14px"
  input:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.paper}"
    typography: "{typography.code}"
    rounded: "{rounded.xl}"
    padding: "12px 16px"
  panel:
    backgroundColor: "{colors.ink-2}"
    textColor: "{colors.paper}"
    rounded: "{rounded.2xl}"
    padding: "20px"
  live-chip:
    backgroundColor: "rgba(228, 87, 46, 0.10)"
    textColor: "{colors.seal-soft}"
    typography: "{typography.label}"
    rounded: "{rounded.full}"
    padding: "4px 12px"
  station-node:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.mute}"
    rounded: "{rounded.full}"
    size: "48px"
  station-node-lit:
    backgroundColor: "{colors.seal}"
    textColor: "{colors.ink}"
  code-chip:
    backgroundColor: "{colors.ink-3}"
    textColor: "{colors.paper}"
    typography: "{typography.code}"
    rounded: "{rounded.lg}"
    padding: "6px 12px"
---

# Design System: Recourse

## Overview

**Creative North Star: "The Return Path"**

Recourse is drawn as a single journey. The mark is an R whose leg loops back on itself and ends in an arrowhead beside a seal-red dot; on the landing page that dot becomes the origin of a seal line that runs down the page, threads every station of the gate, and comes home to a second dot. Everything else in the system exists to keep that line legible: a deep ink ground, quiet hairline rules, generous vertical air, and colour held back so the one red stroke reads as the story.

The world is dark by default and editorial in rhythm. Long ink stretches carry the journey and the product; paper bands interrupt them to carry evidence (sourced incidents, honest limits), like pages laid on a desk. Type is a single expressive grotesque used large and tight, with a monospace reserved for values a machine produced. Density is low on the landing page and moderate on the live page, where panels group live readings without becoming a dashboard of nested boxes.

Imagery is made, not stocked: risograph-textured illustrations generated in the three-colour palette, each shipped with a provenance sidecar. Partner logos appear as single-colour masks that take the surrounding text colour, so no outside brand colour ever competes with the seal.

**Key Characteristics:**
- One seal-red line, born at the mark's dot, is the signature; it is drawn, never decorated.
- Ink ground, paper bands for evidence, seal spent on meaning.
- Bricolage Grotesque at display sizes with tight negative tracking; JetBrains Mono only for machine data.
- Ruled lists and hairlines instead of card grids.
- Motion that draws and reveals, then stops; reduced motion gets the finished state.

## Colors

A three-colour world (ink, paper, seal) with two ink steps for surfaces, one hairline grey and two mutes for secondary text.

### Primary
- **Seal Vermilion** (seal): the return line, the mark's dot, the line's terminal dot, lit stations, passing checks, "Verified" and "connected" outcomes, accepted and on-chain events, live indicators, and the single primary action on a view. Also the keyboard focus ring, text selection and caret.
- **Soft Seal** (seal-soft): hover state of seal buttons and the text colour of live chips, where full seal on a tinted seal ground would vibrate.

### Neutral
- **Night Ink** (ink): the page ground, input fields, unlit station nodes, code blocks inside panels.
- **Raised Ink** (ink-2): panels, the hero live panel, the components band.
- **Well Ink** (ink-3): inline code chips, tonal fills for neutral and refused events, hover wash on ruled rows.
- **Hairline** (line): every rule, divider, panel border, unlit line track and unchecked state.
- **Paper** (paper): primary text on ink, and the ground of evidence bands where ink becomes the text colour.
- **Fog** (mute): secondary text, labels, failed checks and routine events on ink.
- **Pencil** (mute-ink): secondary text on paper bands.

### Named Rules
**The Seal Is Earned Rule.** Seal marks a pass, an acceptance, a live reading, the return line or the one action that moves the story forward. A failure, refusal or broken chain never turns red: it reads in paper (stated plainly) or in mute (routine). Red means "this went through".

**The Borrowed Colour Rule.** Third-party logos render as CSS masks filled with the current text colour (paper at 60 to 80% opacity). No partner brand colour appears on the page.

## Typography

**Display Font:** Bricolage Grotesque Variable (with ui-sans-serif, system-ui)
**Body Font:** Bricolage Grotesque Variable, optical sizing on
**Label/Mono Font:** JetBrains Mono (with ui-monospace), weights 400 and 500

**Character:** One characterful grotesque does all the talking, from 88px headlines down to 12px labels, with optical sizing doing the work a second family would. The mono is a different voice entirely: it only speaks when the value came from a chain, an API or a hash.

### Hierarchy
- **Display** (700, clamp up to 5.5rem, 0.93): the hero headline and the closing statement; tracked to -0.035em, balanced, capped near 12 to 16ch.
- **Headline** (700, clamp up to 3.8rem, 0.98): section heads, tracked -0.03em, capped at 12 to 20ch.
- **Title** (600, clamp up to 1.9rem, 1.08): station titles; list-item titles drop to 1.25rem at 600 with -0.01em.
- **Body** (400, 1rem to 1.125rem, 1.625): explanatory copy in mute on ink or pencil on paper, held to 44 to 60ch.
- **Label** (500, 0.75rem to 0.875rem): stat labels, panel meta, chip text. Set in the grotesque, sentence case, never uppercase-tracked.
- **Data** (JetBrains Mono 400, 1.25rem in stats, 0.75rem inline): block heights, counts, addresses, hashes, contract refs, dates in incident rows; tabular numerals.

### Named Rules
**The Machine Voice Rule.** JetBrains Mono is for values a machine produced: block heights, hashes, addresses, endpoints, event codes, JSON. Human words, including labels and states like "connected" or "not set", stay in the grotesque even inside a mono slot.

**The No Kicker Rule.** Headlines stand alone. No eyebrow labels above them.

## Layout

A single centred column, max 1240px on the landing page and 1360px on the live page, with a 24px side gutter (20px on the live page). Sections breathe with 112px vertical padding, rising to 144px at large screens. The hero splits roughly 1.1 to 1 at large screens, text and mark on the left, the live panel on the right, with the headline block indented 56px (112px from md) so it sits to the right of the line's fall.

The journey owns the middle of the landing page. From md up, stations alternate between 40% and 60% of the width down a field about 330px per station, joined by a bezier path computed in real pixels; station text sits on the outer side of each node at 34% width. Below md the path straightens into a vertical rule aligned to the mobile mark's dot, with nodes on the rule and text to its right.

Evidence bands (paper) and the components band (ink-2) span full width with a hairline top and bottom where needed. Content inside uses two-column grids at lg and collapses to one column below. Breakpoints follow Tailwind: sm 640px, md 768px, lg 1024px.

## Elevation & Depth

Mostly flat and tonal: depth comes from stepping ink to ink-2 to ink-3 and from hairline borders. Shadows are rare and have two jobs only. Seal glows sit under things that are lit (the primary hero action, lit station nodes, the line's terminal dot), so light seems to come from the red itself. Deep, soft drop shadows lift exactly two kinds of object off the ground: the hero live panel on ink and illustration figures on paper.

### Shadow Vocabulary
- **Seal glow, action** (`box-shadow: 0 10px 30px -10px rgba(228,87,46,0.7)`): the hero's primary action only.
- **Seal glow, station** (`box-shadow: 0 8px 30px -6px rgba(228,87,46,0.55)`): a station node once lit.
- **Seal glow, terminal** (`box-shadow: 0 6px 24px -4px rgba(228,87,46,0.6)`): the dot where the return line ends.
- **Deep lift on ink** (`box-shadow: 0 30px 80px -30px rgba(0,0,0,0.8)`): the hero live panel.
- **Deep lift on paper** (`box-shadow: 0 40px 80px -40px rgba(16,19,24,0.6)`): an illustration figure on a paper band.

### Named Rules
**The Light From The Seal Rule.** A coloured shadow is only ever seal, and only under something that is itself seal.

## Shapes

Soft, rounded rectangles with consistent steps: 8px for code chips and nav links, 12px for buttons and inputs, 16px for panels and result lists, 24px for the hero panel and illustration figures. Status chips, filter chips, station nodes, event icons and every dot are full circles, echoing the mark's dot. Strokes are round-capped and round-joined everywhere: the mark at stroke 5 on a 64 grid, the return line at 3px, lucide icons at their default round caps. Borders are 1px hairlines; station nodes use a 2px ring.

## Components

### Buttons
- **Shape:** gently rounded (12px).
- **Primary:** seal fill, ink text, semibold, 14px by 24px (12px by 20px inside the badge checker). Trailing arrow nudges right on hover.
- **Hover / Focus:** fill shifts to soft seal over 200ms on the expo-out curve; press scales to 0.97; focus shows a 2px seal outline offset 3px.
- **Ghost:** transparent with a hairline border and paper text; hover lifts the border toward paper at 60%.
- **Nav Live:** a small paper-filled pill-rectangle (8px radius) with ink text and a seal radio icon; the only paper button on ink.

### Chips
- **Live chip:** full-round, seal at 10% as ground, soft-seal label at 0.75rem medium, led by a pinging seal dot. Used only for readings that are live right now.
- **Live badge (live page header):** seal at 15%, mono "live" with a pulsing dot.
- **Suggestion / filter chip:** full-round, hairline border, mute text; hover or selection turns the border seal and the text paper (selected adds a 15% seal wash).

### Cards / Containers
- **Panel (live page):** 16px radius, ink-2 ground, hairline border, a header row (icon in mute, semibold title, optional action) ruled off from a 20px body. Panels never contain another bordered card.
- **Hero live panel:** 24px radius, ink-2, hairline border, deep lift shadow, 20 to 24px padding; holds a two-cell ruled stat row and the embedded badge checker.
- **Figures:** illustration in a 24px-radius frame with a short mute caption stating it was generated for Recourse.

### Inputs / Fields
- **Style:** ink ground, hairline border, 12px radius, mono text at 0.875rem (0.75rem in the evidence form), mute placeholder.
- **Focus:** border turns seal; no glow.
- **Disabled:** submit drops to 40 to 50% opacity.

### Navigation
- **Landing:** fixed, 64px tall, ink at 90% with backdrop blur and a hairline bottom at 60%. Mark at 30px with the bold wordmark; mute text links that turn paper on hover; the paper Live button at the end.
- **Live page:** sticky variant at 95% ink, mark at 28px plus the live badge.

### Ruled Lists
Incidents, limits, Concordium components and identity rows are ruled lists: a hairline top on each item (ink at 15% on paper, line on ink), generous vertical padding (24 to 28px), a mono key or date column where one exists, and no boxes. Linked rows get a faint ink-3 wash on hover.

### The Return Path (signature)
The mark draws itself in sequence (stem and bowl, then leg, then arrowhead) and the dot springs in last. The seal line starts exactly at the dot's measured position and scales down the hero as the page scrolls, then hands off to the journey path. Each station is a circular node on the line: unlit it is an ink circle with a 2px hairline ring and a mute icon, and its text sits at 45 to 50% opacity; when the line reaches it the node fills seal with an ink icon and a seal glow, and the text rises and goes fully opaque. The path ends by curling back and running home to a terminal seal dot.

### Badge Checker
A form (mono input plus seal "Run the gate" button), two suggestion chips, then a ruled checklist of the registry checks. Idle checks show a dashed hairline circle; while loading each shows a mute spinner; results spring in one by one with a 90ms stagger, a seal check for pass and a mute cross for fail. The verdict line is seal when the badge is valid and paper when it is not. Standalone it sits in its own 16px ink-2 container; in embedded mode (inside the hero panel or a live panel) it drops the container and keeps only a hairline top rule, so no card nests inside a card.

### Event Timeline (live page)
A vertical hairline joins 40px circular event icons. Tone carries meaning: seal at 15% with seal icon for accepted and on-chain events, ink-3 with paper icon for refusals and penalties, ink-3 with mute icon for routine events. Rows expand to show link pills (ink-3, 8px radius), a mono prev/hash pair and the JSON entry in an ink well.

### Imagery
Generated editorial illustrations with a screen-printed risograph texture, limited strictly to ink, paper and seal, no text and no logos. Every shipped raster has a JSON provenance sidecar beside it recording the prompt, the model and the date. Brand logos are single-colour SVGs applied as CSS masks.

## Do's and Don'ts

### Do:
- **Do** start the seal line at the mark's dot, measured from the shared mark geometry, at both mark sizes.
- **Do** spend seal only on the return line, dots, lit stations, passes, accepted or live states and the one primary action per view.
- **Do** render failures, refusals and broken chains in paper or mute, stated plainly.
- **Do** set machine values (heights, hashes, addresses, contract refs, JSON) in JetBrains Mono with tabular numerals, and everything human in Bricolage Grotesque.
- **Do** build stations and evidence as ruled waypoints and ruled lists with hairlines.
- **Do** use embedded mode for the badge checker whenever it sits inside another container.
- **Do** ship every generated illustration in the three-colour palette with a provenance sidecar beside it.
- **Do** give reduced-motion users the finished state: line fully drawn, stations lit, reveals already in place.

### Don't:
- **Don't** colour a failed check, a rejection or an error in seal or any other red.
- **Don't** turn stations into floating cards or a feature-card grid.
- **Don't** nest a bordered card inside a panel.
- **Don't** use mono for labels, headings or prose.
- **Don't** show partner logos in their brand colours; mask them to the text colour.
- **Don't** add a second scroll-driven animation competing with the line.
- **Don't** use stock photography or illustrations outside the ink, paper and seal palette.

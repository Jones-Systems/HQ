# Variation producer brief (shared by every round)

You produce ONE coherent, high-quality design direction for one area of HQ, rendered and self-critiqued. Another producer (a different model) is producing a competing direction for the same area at the same time. The coordinator renders both, a flow reviewer critiques them, and the next round improves the strongest ideas.

## HQ in one paragraph

HQ is one Electron desktop workspace (React renderer, `@hq/ui` kit in `packages/hq-ui`) with Design, Social, Work and Wiki domains under a slim left domain rail, secondary sidebars, and Settings as a full page. The identity in code today: cool neutral surfaces, restrained blue accent, compact sans interface text, filled selection (no stripes), an 8px control radius (`--hq-radius-control`), light/dark/system appearance, and four switchable dark palettes (Slate, Warm Graphite, Harbor, Sage). Captured artwork, previews and exports (`data-hq-content`) are invariant: no filter, opacity, blend or motion on them.

## Read before designing

- `docs/design/hq-overhaul-20261201/README.md` (index) and, when present, `synthesis/design-synthesis.md`, `research/top-patterns.md`, `research/reference-patterns.md`, `baseline/summary.md`, `baseline/flow-walk.md`, `baseline/shots/` (real screenshots of today's app), `critique/` (previous round's critique, from round 2 on).
- Tokens: `packages/hq-ui/src/tokens/hq-tokens.css` and `hq-tokens.json`, `packages/hq-ui/src/palettes.ts`, `packages/hq-ui/src/motion/motion.css`.
- The real source for your area (paths are in your task). Design for the real data model and controls that exist, plus the missing behaviours users expect.
- Older prototypes from October (useful history, not a constraint): the private `hq-design-review` source's `public/prototypes/` (its local path is given in your task, not recorded here).

## Deliverable (write only inside your own directory)

`docs/design/hq-overhaul-20261201/variations/<area>/<producer>/`, for example `variations/d3-board-flows/opus-r1/`:

1. `index.html`: a self-contained gallery page for your direction. Start with a one-paragraph concept, then full-screen mockups of the key screens, then component/state sheets. Light and dark side by side or togglable (`?theme=light|dark`). Copy the token CSS you need into your directory and build on HQ's real `--hq-*` variables, adding new tokens explicitly (prefix proposals `--hq-*` and list them). No external network: system font stack, inline SVG icons.
2. Motion: demonstrate it in the HTML with CSS animations/transitions (hover, press, enter/exit, drag lift/drop, panel open, toast, layout change) and honour `prefers-reduced-motion`. Give a motion spec table (trigger, property, duration, easing/spring, distance, reduced-motion fallback).
3. `renders/*.png`: render every key screen at 1440x900 in light and dark with headless Chromium, e.g. `chromium --headless=new --disable-gpu --hide-scrollbars --window-size=1440,900 --screenshot=renders/<name>-light.png "file://<abs>/index.html?theme=light&screen=<name>"`. Look at every PNG yourself (Read the image) and fix what looks wrong before you finish. Rendering bugs, clipped text, overlapping elements and low contrast are your responsibility.
4. `rationale.md`: concept and name; what changes versus today and why (cite baseline screenshots or source); the user flows it improves step by step, including expected-but-missing behaviours it adds; the component/state specs; motion spec; accessibility (contrast, focus, keyboard, reduced motion, forced colours); implementation notes (which files, tokens and components change; what stays); risks; and your own honest critique of the weakest parts.

## Rules

- Synthetic, fictional data only (existing fixtures use names such as "Larkspur Tea Co." and "Atlas Weekend Market"). No personal data, host paths or secrets in deliverables; repo-relative paths only in text.
- Never copy third-party screenshots or images; describe patterns in words.
- Do not run git anywhere, do not edit files outside your directory, do not build or launch HQ unless your task says so. The VPS is shared: keep Chromium renders serial.
- Your final message: the direction's name, a 10-line summary, the list of renders, and the three ideas you think the other producer is least likely to have.

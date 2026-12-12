# References library and composed section

Browse screenshots and saved links, record notes and patterns, organize
collections and inspect provenance, rights and project use. The composed
[References section](../../modules/design/app/sections/references/View.tsx) puts
the [library](../../modules/design/references/ui/ReferenceLibraryPanel.tsx) and
[screenshot queue](../../modules/design/app/sections/references/ScreenshotImport.tsx)
inside the [graph panel](reference-graph.md). The library remains available
when the graph is empty. An access banner can keep the graph visible.

## Known entry points

- Desktop Design → Inspiration → References (`resources/references`).
  [The composition wrapper](../../modules/design/app/compose/closure-views.tsx)
  mounts the section over its workspace environment. Restored Design destination
  and the command palette provide additional paths; see the
  [Design chrome](../../modules/design/ui/src/domain.tsx).
- Reference navigation resolves library references to `resources/references` in
  [reference reads](../../modules/design/app/compose/reference-reads.ts).
  Following the destination opens the section without selecting an item or launching work.
- [Integration preview](../../modules/design/preview/README.md), port 5197:
  labelled fake shell → Resources → References. Its descriptor mounts the
  library alone; it does not prove the production section composition.
- Combined section-local harness, port 5191, `/combined.html`: real section,
  real CSS and shared panels over fresh synthetic data. See below.

Product/native navigation and real-store availability are **unverified** by
this map. They require their own qualified desktop/workspace setup. The local
combined fixture does not substitute for those checks.

## Combined synthetic recipe

From the HQ root after dependency setup:

```sh
HQD_PREVIEW_CANDIDATE="$(git rev-parse HEAD)" \
  node_modules/.bin/vite build --config modules/design/references/harness/vite.config.ts
node_modules/.bin/vite preview --config modules/design/references/harness/vite.config.ts
```

For uncommitted source, supply an exact working-candidate label and retain a
file hash manifest; HEAD alone would be misleading. Wait for Vite's loopback
ready message, open `http://127.0.0.1:5191/combined.html`, and require all three:
`References` (three cards), `Reference graph`, and `Import screenshots`.
`window.__referencesHarness.candidate` must match the inspected source.
Verify loaded module URLs belong to the intended worktree. There is no separate
harness doctor command. An occupied port fails under `strictPort`; do not kill
its unknown owner.

[The fixture](../../modules/design/references/harness/combined-fixture.ts)
uses the real `createReferencesEnvironment` with fresh labelled fake storage.
It seeds three sample-tagged cards (long/short titles, long app source, patterns
and rights/native status), site/page and app/flow/screen subjects, and two Pricing
captures. Ordered app screens have synthetic portrait PNGs. Source URLs are
fixture metadata. The blob reader exercises production validated data-URL
previews. `previewReads` on `window.__referencesHarness` counts reads.
The fixture revokes any fallback blob URLs on page exit or seed failure.
Reload recreates all fixture data and clears selection. Shared panel widths
persist in origin-local preferences; use visible Show/Hide and resize controls,
or an isolated disposable browser context for defaults. Never clear shared
localStorage. Close the owned tab and stop the exact owned Vite process after
retaining evidence. The harness creates no durable reference-store files.

The integration preview's egress scan deliberately excludes all `app/` imports.
This combined page uses the approved section-local fallback so the production
section can be exercised without weakening that guard or registering an
`app/design-module.ts`.

## Journeys and layout anchors

Start with Alpha, three cards and no open viewer. The combined harness passes
a synthetic project. It omits the desktop callbacks for Projects, Imports and
Taste. Reload resets fixture mutations. These are source-derived journeys.

| Path | Expected result and recovery |
| --- | --- |
| [Browse the library](surfaces-design.md#design-references-library) | Search names, sources or notes. Filter by type, source, pattern, collection, project use or star. Clear filters restores results. Arrows follow grid columns and Home/End reach the first or last card. |
| [Inspect a card](surfaces-overlays.md#reference-details-lightbox) | Open details, inspect provenance and rights, star or use in project. Browse a source or pattern and return with Back to reference. Edit details saves title, notes and patterns separately. Closing attempts to restore the card. |
| [Organize](surfaces-design.md#design-reference-collections) | Create a collection or create and add from details. Change membership by checkbox. Confirming deletion removes the collection and keeps references and files. |
| [Save link](surfaces-design.md#design-saved-reference-link) | Enter a synthetic public HTTP(S) address and optional notes. Save retains the fragment without fetching the site. A duplicate preserves existing details. Import screenshot queues a separate image with this source. |
| [Import screenshots](surfaces-design.md#design-screenshot-import) | Choose or drop synthetic PNG, JPEG or WebP files. Review title, local capture time, site or app and patterns. Apply to the rest only by choice. Submit explicitly, skip or clear the queue. Screenshot URLs drop fragments. Publication rights start unknown. |
| Recover an import | Retry a definite failure. Reload and check the library before repeating an unconfirmed save. A library save can succeed while graph grouping fails. View screenshot can reveal an item outside the filters. |
| [Browse flow screens](surfaces-overlays.md#reference-flow-screen-viewer) | Use the single Flow button or Browse flows picker when available. Inspect one captured step at a time. This viewer has no transition editor. |

The harness uses a 24 px inset. [Reference styles](../../modules/design/references/ui/references.css)
give the results grid a 204 px minimum track where space permits. Thumbnails
contain the image and preserve its colors. A portrait result can increase the
whole grid’s thumbnail height. Titles clamp to two lines and sources truncate.
A bookmark has its own placeholder.

Measure the named containers. The library header adapts at 639, 415 and 255 px.
At 479 px and below, the import form uses one column. The shared
[screen viewer](../../modules/design/references/ui/ScreenViewer.tsx) places
details beside the stage from 602 px, unless hidden. Actual size makes the
image focusable for panning. Left/Right moves between results outside fields
and the zoomed image. Escape closes the viewer. The graph has its own 1099 px
rule for subject details.

## Checks and evidence

Affected commands (serial, with local capacity admission):

```sh
node --test --test-concurrency=1 modules/design/references/test/*.test.ts
node_modules/.bin/tsc -p modules/design/references/tsconfig.json
node_modules/.bin/vitest run --config modules/design/references/vitest.config.ts
node_modules/.bin/tsc -p modules/design/app/sections/tsconfig.json
node_modules/.bin/vitest run --config modules/design/app/sections/vitest.config.ts
node --test --test-concurrency=1 modules/design/preview/test/*.test.ts
npm run typecheck
npm run build
```

The combined rendered check targets the graph, library and import controls
together. Graph checks cover instruction order and selected detail semantics.
The [earlier graph measurements](reference-graph.md#candidate-evidence) apply
only to their recorded candidate. The journeys above and the changed container
rules have no new browser or native evidence here.

## Insets/stability candidate evidence

The following observations concern the 2026-10-21 correction only. Deterministic effect
tests reproduce the former image-node removal, then prove retained image identity,
no repeated selection reads, deduplicated pending reads and stale provider/deletion
handling. Browser checks at container widths 1099, 1100 and 1440 in both themes
use three seeded cards plus one explicitly imported synthetic image: zero card
rectangle movement, zero removed thumbnails and zero extra preview reads when
switching between already-open details. First open may reposition content.
The narrow details body scrolls at 40vh; full provenance remains reachable.
At 760px viewport and 200% text, the checked details endpoint remains reachable
without horizontal overflow. Other extreme text-spacing/native journeys are not
inferred. Exact source/build hashes and captures stay in the task's private
evidence; the evolving Work Note records publication and check status.

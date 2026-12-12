# Working in an HQ project

<!-- codex-section:begin id="spec.hq-studio#ctx.artifact-header.001" -->
Artifact Type: engineering-spec
Artifact ID: spec.hq-studio
Purpose: Connect project discovery, visual editing, review and planning in the desktop app.
Governing artifact: spec.hq-bootstrap
Specification owner: HQ integration
Consumers: Desktop, Design, Social, Work and Wiki
Authority effect: none
<!-- codex-section:end id="spec.hq-studio#ctx.artifact-header.001" -->

<!-- codex-section:begin id="spec.hq-studio#ctx.outcome.001" -->
## Start with the work

A project is the place where someone can recognize an app, find its screens,
try the experience, change a layout, discuss a particular version and return
to see what changed. The first visit should show available projects. Offer a
fictional session separately. On return, favor the existing project, selection
and view. Keep the editable spatial canvas distinct from the flow map.

Use one navigation tree and a single command search. Keep Design, Social,
Work and Wiki reachable during a review. Use flat, resizable panels and give
the main surface space when a window narrows. Place secondary actions with
the selected thing. Keep screenshots uncropped and free from theme effects.
Expose keyboard alternatives for direct manipulation. Restore focus when a
drawer closes. Provide a reduced-motion path for every optional animation.

The design follows the [existing HQ choices](hq-ui-modernization.md) and the
[interactive project workflow](../work-notes/hq-interactive-projects.md).
Relevant precedents include [Figma flow starts](https://help.figma.com/hc/en-us/articles/360039823894-Create-and-manage-prototype-flows),
[comments tied to a prototype](https://help.figma.com/hc/en-us/articles/360039824594-Comment-on-prototypes),
[Mobbin search continuity](https://mobbin.com/changelog/2026-08-05-a-better-way-to-search),
[Linear's quieter interface](https://linear.app/now/behind-the-latest-design-refresh)
and [linked pages in Notion Calendar](https://www.notion.com/help/guides/getting-started-with-notion-calendar).
These inform behavior without adding runtime dependencies.
<!-- codex-section:end id="spec.hq-studio#ctx.outcome.001" -->

<!-- codex-section:begin id="spec.hq-studio#req.journey.001" -->
## A continuous journey

1. Choose a source once. Show recognizable apps and screens on refresh.
   Keep local build outputs, a connected live experience and saved versions
   distinguishable. A thumbnail alone must never imply an interactive site.
2. Open a live entry deliberately. A fresh capture or saved build screen
   belongs to one project. Save its provenance, image and thumbnail before
   offering it in the gallery, on a canvas, or as a flow step.
3. Position, label, resize, align and group cards. Panning changes the view.
   Moving a card changes layout. A board link is a visual aid. A hotspot
   changes the path through a saved flow.
   Make edits reversible and leave the underlying capture unchanged.
4. Play from an identified screen, switch among the four flow views, compare
   exact versions in four layouts and optionally fade between two of them.
   Return from review with the original selection and position intact.
5. Place a point or region comment on an exact version. Show the saved mark
   with its context before preparing work for a receiving thread. Keep an
   unsent draft when routing is unavailable or ambiguous. Any external send
   requires a supported connection, exact destination and user confirmation.
6. Search inspiration by intent, preserve the source link and import only
   material the user has chosen to store. Keep fictional examples isolated.
   Connect the review to tasks, Wiki references and scheduled work. Returning
   from a reference restores the originating record without starting work.
<!-- codex-section:end id="spec.hq-studio#req.journey.001" -->

<!-- codex-section:begin id="spec.hq-studio#impl.boundaries.001" -->
## Ownership and failure behavior

The Electron main process owns native selection and private storage of folder
locations. The renderer can select a folder through the host, list bounded
metadata, read verified image bytes and forget access by opaque ID. Reading a
build must never execute it. Treat changed identities, traversal, escaping
links, oversized files, stale digests and partial enumeration as failures of
the affected read. Keep other sources and all previously saved work intact.

Reuse the existing Projects registry, version repository, blob store and
revision notifications. Bind a source explicitly or by an existing durable
identity. Never guess by a matching display title. Independent readers include
Projects, Canvas, Flows, Compare, Annotations, Taste and Requests. Multiple
refreshes must preserve previous versions without duplicating unchanged
screens. Revision conflicts leave the prior data intact. No migration, global
registry cutover, production export or live connector activation is implicit.

The shell owns navigation, focus and domain return. Design owns active version
and board state. Services keep their existing authority over Planner and
Social writes. Unknown delivery must retain the original operation for
reconciliation. Neither sample data nor a failed connection can manufacture a
successful result. Rolling back the application leaves chosen files untouched
and saved captures in their existing record and blob formats.
<!-- codex-section:end id="spec.hq-studio#impl.boundaries.001" -->

<!-- codex-section:begin id="spec.hq-studio#impl.review.001" -->
## From a build to a comment

- The [build producer](../design/studio-builds.md) publishes PNGs and a
  manifest inside a project's `.hq/builds/<build-id>/` directory. Keep the
  filename stable across builds for the same screen. A new source revision
  identifies the code to discuss. A loose image without one can still be
  arranged or annotated. Never invent a revision for a change request.
- A selected version can start a saved flow or a quick walkthrough. Quick
  playback uses that version and the latest screen in each other view.
  Saving the walkthrough makes those choices explicit. Outline, map,
  storyboards and player operate on one saved document.
- A comment stores coordinates in capture space. Pan, image fitting and
  theme changes affect presentation only. Captures can be compared without
  silently updating a mark to a different version. A reviewed request is a
  separate record with a frozen source and the chosen evidence.
- In the manual handoff, verify the destination before freezing, recheck
  before copying and verify again when opening a thread. Show the proposed
  text, distinguish external material from destructive intent and identify
  the destination. Opening a thread carries no comment in its address.
  The user pastes and sends in Jones Code. Copying, opening and delivery
  are separate outcomes. Ambiguous delivery must never trigger an automatic
  second attempt.
- A source bookmark uses a separate workspace document. A legacy capture
  reader must still see the original library. Saving a URL does not download
  the provider's images or confer permission to import them.
<!-- codex-section:end id="spec.hq-studio#impl.review.001" -->

<!-- codex-section:begin id="spec.hq-studio#test.acceptance.001" -->
## Evidence to collect

- Run the real app on an isolated profile with synthetic sources. Start empty,
  enroll, save, arrange two versions, connect, play, comment and reopen.
  Verify stored bytes and context. Change one source, refresh twice, remove
  access, and check the old anchor still resolves.
- Exercise malformed input, unavailable roots, read-only storage, competing
  revisions, missing captures, ambiguous routing and unknown dispatch.
  Verify the absence of unintended writes, retries and outgoing messages.
- Inspect light and dark views at 1440 × 900 and 760 × 560, keyboard paths,
  reduced motion, long labels, zoom and return focus. Check startup and
  interaction delays against the same fixture and environment.
- Check timed scheduling, task movement, Wiki reference return, restart and
  offline recovery. Run the affected suites and the required hosted checks.
  Keep production connectivity, installation and synthetic evidence distinct.
<!-- codex-section:end id="spec.hq-studio#test.acceptance.001" -->

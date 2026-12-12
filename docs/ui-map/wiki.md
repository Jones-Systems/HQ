# Wiki reading and discovery (partial)

The [desktop assembly](../../apps/desktop/src/modules.tsx) supplies a read-only
client, toast and Settings route. The [browser preview](../../apps/desktop/src/preview/composition.tsx)
shows Wiki as unavailable. All journeys below remain **unverified**. See the
[layout design](../../modules/wiki/ui/design-20261103.md) and
[Wiki cards](surfaces-wiki.md) for ownership and selectors.

## Enter and find a page

| Entry | What to look for |
| --- | --- |
| Rail, Go to, restored destination or page reference | [Setup](surfaces-wiki.md#wiki-setup-gate) checks source list and index status before loading content. No configured repository yields a setup card. Two unavailable responses yield one notice. Check again or Try again repeats the reads. Open Settings targets Local Wiki |
| Home (`home`) | Separate index status and remote freshness in each repository’s Details. A previous index can stay usable. Check status requests local information only. Start reading uses topic previews until Recently opened is available |
| Wiki sections or a repository shortcut | After setup the [rail](navigation.md) or narrow Navigation sheet hosts Wiki’s own Home, repository states, recents and Settings. Up/Down and Home/End move through those buttons. Only standalone Wiki has an inner sidebar and a [Browse drawer](surfaces-overlays.md#wiki-browse-drawer) at 839 px or less |
| [Topics](surfaces-wiki.md#wiki-topics-browser) (`topics/bl`, `topics/appdev`) | Select the repository, open a Home shortcut’s branch or return to All topics. Filter the listed topics and pages. A valid filter with no matches can search page text in that repository |
| [Search](surfaces-wiki.md#wiki-search) (`search?q=<query>`) | / focuses the field. Suggestions offer aliases, choices and ranked hits. On results the same field updates the list as you type. Narrow the repository scope, choose a candidate or return to All. Ambiguity and filter state live in the session |

## Read and explore

Open `page/<namespace>/<encoded path>` from an eligible link or result.
[Page details](surfaces-wiki.md#wiki-reader) holds properties and provenance.
The article can show parsed content, a plain-text fallback, a missing-body
notice or a cached page with a refresh warning. A missing page can offer
search and Back. A different revision can offer Reload page.

At 760 px of reader width the outline, backlinks and outgoing links move into
a sticky rail. At smaller widths jump controls lead to the sections below the
article and Back to reading restores the prior position. A
[link preview](surfaces-overlays.md#wiki-link-previews) can appear on hover
or focus. Missing and external text has no navigation action.

[Page graph](surfaces-wiki.md#wiki-page-graph) shows resolved neighbours by
direction, using the article and available backlinks. It omits the current page
and groups reciprocal links once. Filter, show up to eight more, or follow a
node. Partial and failed backlink reads have their own notices. Drawing and
filtering request no extra pages. Escape clears a filter before closing the
panel.

## Return between Wiki and Work

- **From Work** open a linked Wiki page from item detail. The shell carries
  the originating item. Back can restore that item. While a return trail is
  present the reader omits Find in Work.
- **From Wiki** use [Find in Work](surfaces-wiki.md#wiki-find-in-work) on an
  eligible page. Submit a separate title query to see up to eight workspace
  matches. The lookup shares no article text. Choosing a match asks the shell
  to resolve the original reference. A usable target opens Work with **Back
  to Wiki page**. Resolution can instead leave a read-only notice. Closing the
  panel drops the query and matches. No link is stored and no task starts.
- **Within Wiki** [History](surfaces-overlays.md#wiki-history-popover) keeps up
  to 100 visits with scroll and return focus where possible. Search scope,
  topic choices and graph state can be restored per visit. The view factory
  retains session state across domain remounts. Alt+arrows take available Wiki
  history steps outside editing fields. Shell reference Back remains available
  at the boundary. Explicit domain selection clears the shell trail.

## Synthetic prerequisites and evidence gap

Committed invented fixtures are in `modules/wiki/ui/fixtures/synthetic.ts`. UI tests use the disposable happy-dom host in `ui/test/{dom,render,support}.ts`; app setup tests use an injected synthetic bridge. These are test entry points, not a qualified browser/native launch recipe. The historical W1/W2 external harness and captures are not imported or asserted available. A fresh native/build/capture route must be admitted by the serial verifier; no setup, server or reset command ran here.

The later executor must own its fixture session, scratch and exact cleanup, preserve evidence outside disposable scratch and bind every result to source/build, route, input state, viewport/text settings, date and capture location. Do not reset shared storage. Private corpus/configuration and account data remain excluded.

Exercise all routes above with light/dark/system appearance, narrow/intermediate/wide windows and breakpoint neighbors; long titles/paths/properties, 200% text, spacing stress and 320 CSS-pixel reflow. Check first/last scroll gutters, outline and preview positioning/fallbacks, reduced motion, focus after navigation, overlay dismissal, inert rendering and assistive-technology announcements. Inspect representative shared feedback/cache/preview consumers separately; none were driven here. Gallery completion requires a later real presentation export and capture, never source-generated screenshots.

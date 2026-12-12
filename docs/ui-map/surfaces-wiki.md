# HQ UI map › Wiki

Wiki reads local repositories in separate namespaces, BusinessLessons (`bl`) and App Development (`appdev`). [Setup](#wiki-setup-gate) precedes the view on mount. [Page graph](#wiki-page-graph) explores connections already returned to the reader. [Find in Work](#wiki-find-in-work) is a separate, optional navigation path.

Each card is a surface. Fields: **Entry points** (how a user or another surface reaches it), **Destinations** (module-local route strings it accepts), **Source** (owning files), **Selectors** (stable handles: `name` = accessible name, `attr` = attribute, `class` = CSS class, `text` = visible text or title, `route`, `key` = storage key), **States**, **Keyboard**, **Shared components**, **Evidence** and, where they apply, **Missing / limits**. The same data, in machine-readable form, is in [`registry.json`](registry.json); the drift check in `apps/desktop/src/ui-map/ui-map.test.ts` keeps both honest. Evidence states are `unverified`, `verified`, `blocked` and `inconclusive`; a `verified` entry marked *(historical)* was observed on an earlier candidate and does not qualify the current source. Nothing in these cards was upgraded by running a check.

See [reading and discovery](wiki.md), the [layout design](../../modules/wiki/ui/design-20261103.md), [Browse drawer](surfaces-overlays.md#wiki-browse-drawer), [history popover](surfaces-overlays.md#wiki-history-popover) and [link previews](surfaces-overlays.md#wiki-link-previews).

## Frame and setup

### Wiki domain frame

`wiki.frame` · status **built** · evidence unverified

- **Entry points:** Desktop rail → Wiki (Ctrl/⌘+4) or a repository · Go to → Wiki or topics, palette Wiki search, saved destination or a resolved page reference
- **Destinations:** `home`, `topics/<namespace>`, `search?q=<query>`, `page/<namespace>/<path>`
- **Source:** [`domain.ts`](../../modules/wiki/app/src/domain.ts), [`client.ts`](../../modules/wiki/app/src/client.ts), [`port.ts`](../../modules/wiki/app/src/port.ts), [`view.ts`](../../modules/wiki/ui/src/view.ts), [`chrome.ts`](../../modules/wiki/ui/src/chrome.ts), [`context.ts`](../../modules/wiki/ui/src/context.ts), [`destinations.ts`](../../modules/wiki/ui/src/destinations.ts), [`session.ts`](../../modules/wiki/ui/src/session.ts), [`wiki-view.css`](../../modules/wiki/ui/src/wiki-view.css), [`wiki-chrome.css`](../../modules/wiki/ui/src/wiki-chrome.css), [`wiki-domain.css`](../../modules/wiki/app/src/wiki-domain.css), [`modules.tsx`](../../apps/desktop/src/modules.tsx), [`PresentationShell.tsx`](../../apps/desktop/src/PresentationShell.tsx), [`primary.ts`](../../apps/desktop/src/navigation/primary.ts), [`composition.tsx`](../../apps/desktop/src/preview/composition.tsx), [`setup.ts`](../../modules/wiki/ui/src/setup.ts), [`view-sidebar.ts`](../../modules/wiki/ui/src/view-sidebar.ts), [`Rail.tsx`](../../apps/desktop/src/shell/Rail.tsx), [`section-navigation.tsx`](../../apps/desktop/src/shell/section-navigation.tsx)
- **Selectors:** class `wiki-view`, class `wiki-topbar`, attr `aria-label': 'Wiki'`, text `Close navigation`, text `Wiki settings`, class `wiki-loading`, class `wiki-notice`, attr `data-sidebar`, class `wiki-scroll`, attr `data-return-key`, name `Wiki sections`, class `wiki-sections`, attr `data-hq-nav-id`, class `wiki-side-state`
- **States:** The desktop injects a read-only Wiki service, Settings action, shell references and toast port. The restricted browser preview substitutes an unavailable page. The module fills the workspace and owns scrolling. A shell domain change remounts the view. Its session and cache live on the view factory and survive those remounts. Home, topics, search and page destinations use namespace-aware navigation. An invalid destination falls back to Home with a reason. Ambiguous choices can be local history entries. On desktop, Wiki sections render in the rail or Navigation sheet after setup. Repository status, recent pages and Wiki settings belong to the Wiki branch. Standalone Wiki keeps its inline sidebar or Browse drawer. A changed repository retires its cached reads, recent pages and reading positions. A removed destination returns to Home. A transient status change preserves the current session
- **Keyboard:** / focuses Wiki search outside typing. Ctrl/⌘+K belongs to the shell · Alt+←/→ moves within Wiki history when possible. At the boundary the shell can handle reference Back · In hosted Wiki sections use Up/Down, Home or End among buttons
- **Shared components:** WikiSetupGate, Wiki session, Wiki cache, ReferencePort, shell toast
- **Evidence:** every entry on the recovery candidate (route, layout, keyboard, native): `unverified` — existing map states all Wiki entries unverified; historical W1/W2 captures are not imported
- **Note:** The Wiki UI is built from `createElement` helpers in `.ts` files (`h(...)`), so selectors are class names (`wiki-*`) and aria-labels rather than JSX attributes.
- **See also:** [Wiki reading and discovery (existing map)](wiki.md), [Wiki design](../../modules/wiki/ui/design-20261103.md)

### Wiki setup gate

`wiki.setup-gate` · status **built** · evidence unverified

- **Entry points:** Desktop Wiki mount before Home or any deeper destination · Check again after setup or Try again after an unavailable response
- **Source:** [`setup.ts`](../../modules/wiki/ui/src/setup.ts), [`status.ts`](../../modules/wiki/ui/src/status.ts), [`domain.ts`](../../modules/wiki/app/src/domain.ts), [`client.ts`](../../modules/wiki/app/src/client.ts), [`outage.ts`](../../modules/wiki/ui/src/outage.ts), [`modules.tsx`](../../apps/desktop/src/modules.tsx), [`PresentationShell.tsx`](../../apps/desktop/src/PresentationShell.tsx)
- **Selectors:** name `Set up the Wiki` (region); text `Set up the Wiki`; text `Checking Wiki setup…`; text `Check again`; text `Try again`; text `Open Settings`; attr `data-wiki-setup`; attr `data-code`; attr `data-reason`; text `Settings › Data sources › Local Wiki`; text `Connect a local repository`
- **States:** Checking Wiki setup… reads the sources and index status together. Content waits for that decision. An answered index with no namespaces and no listed sources shows one setup card. Open Settings targets Local Wiki when supplied. Check again repeats the two reads. Two unavailable responses show one notice with Try again. Other results can reach the full view, where partial failures and stale indexes have their own notices
- **Shared components:** WikiSetupGate
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **See also:** [Settings Local Wiki](surfaces-settings.md#settings-local-wiki)

### Wiki top bar and history

`wiki.topbar` · status **built** · evidence unverified

- **Entry points:** Wiki header after setup · History → session entry or jump from a breadcrumb
- **Source:** [`view-topbar.ts`](../../modules/wiki/ui/src/view-topbar.ts), [`view-history.ts`](../../modules/wiki/ui/src/view-history.ts), [`history.ts`](../../modules/wiki/ui/src/history.ts), [`view-combobox.ts`](../../modules/wiki/ui/src/view-combobox.ts), [`icons.ts`](../../modules/wiki/ui/src/icons.ts), [`wiki-chrome.css`](../../modules/wiki/ui/src/wiki-chrome.css), [`view.ts`](../../modules/wiki/ui/src/view.ts), [`chrome.ts`](../../modules/wiki/ui/src/chrome.ts), [`session.ts`](../../modules/wiki/ui/src/session.ts)
- **Selectors:** name `Breadcrumb` (navigation); text `Browse`; text `Forward`; text `Back`; name `History` (button); class `wiki-topbar`; class `wiki-topbar-end`; class `wiki-searchbar`; name `Wiki navigation` (group); name `Session history` (navigation); attr `data-entry`; class `wiki-nav-reason`; text `No earlier Wiki page in this session.`
- **States:** Back and Forward follow up to 100 in-session entries. A focusable group explains each disabled direction. History focuses the current step and lists newest first. Breadcrumb actions depend on location. At 559 px and below only the current crumb remains. Standalone narrow layouts add Browse. The hosted top bar relies on shell navigation. Search switches between suggestions and live results. A history jump tries to restore scroll, focused return key and saved search scope. A live query replaces its entry. Choosing a page before that replacement still records the typed query
- **Keyboard:** Alt+←/→ uses available Wiki history. / focuses the search input · History supports ↑/↓, Home, End and Enter. Escape closes and returns to the trigger. Escape also dismisses a disabled action’s explanation
- **Shared components:** Wiki SearchBox, Wiki HistoryMenu
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

## Browse, search and read

### Wiki Home

`wiki.home` · status **built** · evidence unverified

- **Entry points:** Wiki → Home, shared rail or Go to · Invalid Wiki destination after setup
- **Destinations:** `home`
- **Source:** [`view-home.ts`](../../modules/wiki/ui/src/view-home.ts), [`view-sidebar.ts`](../../modules/wiki/ui/src/view-sidebar.ts), [`status.ts`](../../modules/wiki/ui/src/status.ts), [`wiki-home.css`](../../modules/wiki/ui/src/wiki-home.css), [`view.ts`](../../modules/wiki/ui/src/view.ts), [`session.ts`](../../modules/wiki/ui/src/session.ts), [`feedback.ts`](../../modules/wiki/ui/src/feedback.ts)
- **Selectors:** text `Topics to explore`; text `Recently opened`; text `Try again`; name `Topics to explore` (region); name `Recently opened` (region); class `wiki-home-heading`; class `wiki-cards`; class `wiki-card`; class `wiki-card-title`; name `Home` (region); text `Start reading`; text `Check status`; text `Connect the Local Wiki`; text `Set up in Wiki settings`; text `Details`; attr `data-index-state`; attr `data-freshness`; class `wiki-card-browse`; attr `data-notice`
- **States:** Loading, partial read errors and a disconnected view with Try again are separate from the initial gate. Check status reads the local sources and indexes. Repository cards show availability and page count when known. Details discloses ref, commit and indexing information. Local index state and the last remote check are separate. Browse topics needs a usable, nonempty or uncounted index. An older index may remain browsable while changes index. Setup links depend on the injected route. Recently opened lists up to eight pages. With no history, Start reading draws up to two pages per repository from topic previews. Topics to explore links to selected branches
- **Shared components:** Wiki Skeleton, Wiki StatusChip, Wiki Notice
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Wiki topics browser

`wiki.topics` · status **built** · evidence unverified

- **Entry points:** Shell rail or Go to → repository · Wiki sidebar, Home Browse topics or a topic shortcut · Reader repository label or empty graph → Browse topics
- **Destinations:** `topics/bl`, `topics/appdev`
- **Source:** [`view-topics.ts`](../../modules/wiki/ui/src/view-topics.ts), [`topic-tree.ts`](../../modules/wiki/ui/src/topic-tree.ts), [`view-sidebar.ts`](../../modules/wiki/ui/src/view-sidebar.ts), [`destinations.ts`](../../modules/wiki/ui/src/destinations.ts), [`wiki-topics.css`](../../modules/wiki/ui/src/wiki-topics.css), [`view.ts`](../../modules/wiki/ui/src/view.ts), [`view-home.ts`](../../modules/wiki/ui/src/view-home.ts), [`view-status.ts`](../../modules/wiki/ui/src/view-status.ts), [`session.ts`](../../modules/wiki/ui/src/session.ts)
- **Selectors:** name `Topics` (region); name `Repository` (group); name `Filter topics`; text `Filter topics`; class `wiki-topics`; class `wiki-topic-tree`; class `wiki-topic-page-button`; class `wiki-topics-count`; class `wiki-topics-loading`; class `wiki-topic-branch`; text `All topics`; text `Expand all`; text `Collapse all`; text `Find more pages in Wiki search`; text `Clear filter`; attr `data-matches`; text `Search page text`; attr `data-expanded`
- **States:** Repository controls keep BusinessLessons (`bl`) separate from App Development (`appdev`). A branch chosen on Home opens inside its namespace. All topics restores the root. Filter matches words in topic labels and listed page names or folders. Matching branches expand. Use individual toggles or Expand all and Collapse all. A history visit retains filter and expansion choices. Previewed pages open the reader. Find more pages focuses search. With no matches a valid filter can search page text within this repository. Loading, empty and failed reads have separate feedback
- **Keyboard:** Escape clears the filter. ↓ enters results. ↑/↓, Home and End move focus. ←/→ opens or closes branches and moves between child and parent
- **Shared components:** Wiki Skeleton, Wiki Notice, IndexNote
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Wiki search

`wiki.search` · status **built** · evidence unverified

- **Entry points:** Wiki top bar → / or Search the Wiki · Palette Wiki query or `search?q=<query>` · Topics → Search page text, or a missing page’s search action
- **Destinations:** `search?q=<query>`
- **Source:** [`view-combobox.ts`](../../modules/wiki/ui/src/view-combobox.ts), [`view-search.ts`](../../modules/wiki/ui/src/view-search.ts), [`search-data.ts`](../../modules/wiki/ui/src/search-data.ts), [`common.ts`](../../modules/wiki/ui/src/common.ts), [`wiki-search.css`](../../modules/wiki/ui/src/wiki-search.css), [`view.ts`](../../modules/wiki/ui/src/view.ts), [`view-status.ts`](../../modules/wiki/ui/src/view-status.ts), [`history.ts`](../../modules/wiki/ui/src/history.ts), [`view-topics.ts`](../../modules/wiki/ui/src/view-topics.ts)
- **Selectors:** name `Search suggestions` (listbox); name `Search results` (region); name `Disambiguation`; class `wiki-searchbar`; class `wiki-suggest-list`; class `wiki-suggest-item`; class `wiki-hit-folder`; name `Search query` (search); name `Search the Wiki` (combobox); name `Search the Wiki` (searchbox); name `Repositories` (group); text `Search titles, aliases and text`; text `Choose at least one repository to search.`; text `Exact name`; text `Search all repositories`; class `wiki-hit-title`; class `wiki-candidate`; attr `data-truncated`
- **States:** Outside results the combobox debounces suggestions for 150 ms. Alias targets or choices precede up to eight other hits and a full-search option. Invalid or blank queries make no request. On results the same field is a searchbox. Valid edits refresh after 200 ms and replace the destination after 600 ms idle. Repository selections stay in session. Selecting none pauses search. An exact ranked hit gets one Exact name action. Other aliases offer direct navigation or disambiguation. Results can be truncated. Loading, no hits, stale results and failed reads have distinct feedback. A history return can restore scope and the selected hit, including when a result opened before the idle update
- **Keyboard:** ↑/↓ chooses a suggestion. Enter opens it or submits the query. Ctrl/⌘+Enter submits directly. Escape closes suggestions before clearing text · ↓ enters results. ↑/↓ and Home/End move through hits. ↑ from the first hit returns to search
- **Shared components:** Wiki SearchBox, Wiki Skeleton, Wiki Notice, IndexNote
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Wiki reader

`wiki.reader` · status **built** · evidence unverified

- **Entry points:** Page from Home, recent pages, topics, search, history, a reader link or Page graph · Shell reference or restored `page/<namespace>/<encoded path>`
- **Destinations:** `page/bl/<path>`, `page/appdev/<path>`
- **Source:** [`view-reader.ts`](../../modules/wiki/ui/src/view-reader.ts), [`render-ast.ts`](../../modules/wiki/ui/src/render-ast.ts), [`view-outline.ts`](../../modules/wiki/ui/src/view-outline.ts), [`view-links.ts`](../../modules/wiki/ui/src/view-links.ts), [`view-preview.ts`](../../modules/wiki/ui/src/view-preview.ts), [`reader-model.ts`](../../modules/wiki/ui/src/reader-model.ts), [`wiki-reader.css`](../../modules/wiki/ui/src/wiki-reader.css), [`view-status.ts`](../../modules/wiki/ui/src/view-status.ts), [`view-graph.ts`](../../modules/wiki/ui/src/view-graph.ts), [`view-work.ts`](../../modules/wiki/ui/src/view-work.ts), [`session.ts`](../../modules/wiki/ui/src/session.ts), [`recovery.ts`](../../modules/wiki/ui/src/recovery.ts)
- **Selectors:** name `Reader`; name `Page context`; name `Properties` (region); name `Provenance`; name `On this page` (navigation); name `Links from this page` (region); name `Backlinks` (region); class `wiki-article-body`; class `wiki-page-title`; class `wiki-provenance`; class `wiki-linklist`; class `wiki-preview-body`; name `Page navigation` (navigation); text `Page details`; text `Show fewer properties`; text `Shown as plain text`; text `This page has no body text`; text `Back to reading`; text `Reload page`; attr `data-content`; attr `data-section`
- **States:** The title and namespace lead into a parsed article, empty body or plain-text fallback. Page details expands provenance and up to six properties before Show all. At 760 px of reader width and up, Page context is a sticky rail. Below that it follows the article. Contents, Backlinks and Links jump there. Back to reading restores the prior position. Resolved links open pages. Ambiguous links offer choices. Missing and external targets are inert. Hover and focus previews are supplementary. Long outgoing lists expand after eight links. Page graph and an eligible Find in Work panel are mutually exclusive. A revision mismatch can offer Reload page. A failed refresh can leave a cached article visible. Replacing a source reopens its logical address with a new reader. A late result from the old source cannot replace the current page
- **Keyboard:** ↑/↓, Home and End move among outline buttons. Activating a heading focuses its target · Escape dismisses link previews. Wiki history handles available Alt+←/→ moves
- **Shared components:** Wiki Notice, Wiki Skeleton, IndexNote, PreviewProvider
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Wiki page graph

`wiki.page-graph` · status **built** · evidence unverified

- **Entry points:** Open a page → Page navigation → Page graph · Return through Wiki history to a visit with its graph open
- **Source:** [`view-reader.ts`](../../modules/wiki/ui/src/view-reader.ts), [`view-graph.ts`](../../modules/wiki/ui/src/view-graph.ts), [`reader-model.ts`](../../modules/wiki/ui/src/reader-model.ts), [`session.ts`](../../modules/wiki/ui/src/session.ts), [`view.ts`](../../modules/wiki/ui/src/view.ts), [`wiki-reader.css`](../../modules/wiki/ui/src/wiki-reader.css)
- **Selectors:** name `Page graph` (button); name `Page graph` (region); name `Filter connected pages` (searchbox); text `Both directions`; text `Links from here`; text `Links here`; text `Retry backlinks`; text `No matching connections.`; text `Browse topics`; attr `data-direction`; class `wiki-graph-node`
- **States:** The graph groups resolved outgoing links and available backlinks by page key. A self-link is omitted and a reciprocal edge appears once. Drawing and filtering need no extra read. Up to eight nodes appear at first, with each available direction represented. Filter larger lists by title, repository label or path. Show more adds up to eight. Checking, partial, stale and unavailable backlink states explain the limits. Retry backlinks refreshes that input. An empty graph offers Browse topics. Opening a node navigates to its page. The prior visit remembers graph filter, limit, selection and reading position
- **Keyboard:** ↓ enters nodes from the filter. ↑/↓, Home and End move between nodes. Enter opens a page · Escape clears a nonempty filter first, then closes the graph
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Wiki Find in Work

`wiki.find-in-work` · status **built** · evidence unverified

- **Entry points:** Eligible reader → Page navigation → Find in Work
- **Source:** [`view-reader.ts`](../../modules/wiki/ui/src/view-reader.ts), [`view-work.ts`](../../modules/wiki/ui/src/view-work.ts), [`context.ts`](../../modules/wiki/ui/src/context.ts), [`domain.ts`](../../modules/wiki/app/src/domain.ts), [`port.ts`](../../modules/wiki/app/src/port.ts), [`references.ts`](../../apps/desktop/src/references.ts), [`PresentationShell.tsx`](../../apps/desktop/src/PresentationShell.tsx), [`ReturnPill.tsx`](../../apps/desktop/src/navigation/ReturnPill.tsx), [`provider.ts`](../../modules/work/references/provider.ts), [`WorkDomain.tsx`](../../modules/work/nav/WorkDomain.tsx)
- **Selectors:** name `Find in Work` (button); name `Search Work items` (searchbox); text `Find item`; text `Looking for Work items…`; text `No matching items available.`; text `Work search is unavailable.`; text `Couldn’t open that item.`; text `Wiki page`; class `wiki-work-item`; class `hq-return-pill`
- **States:** The action requires a reference port, no existing shell return context and a valid page destination of at most 512 characters. Only submitting the separate, nonblank field looks up Work item titles. The shell uses workspace scope and returns at most eight matches. Page text is never a query. Editing invalidates a pending lookup. Empty, failed and failed-open states have separate messages. Closing drops the query and results. Selecting a result passes its original reference for resolution. The shell can open Work and offer Back to Wiki page, or keep a read-only notice. No link is saved and no task starts
- **Keyboard:** Enter submits the title. Escape closes and restores the reader control · Use shell Back for the return trip. Direct domain navigation clears the trail
- **Shared components:** ReferencePort, ReturnPill
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Wiki loading, failure and cache states

`wiki.recovery` · status **built** · evidence unverified

- **Entry points:** Shared by Home, search, topics and the reader
- **Source:** [`load.ts`](../../modules/wiki/ui/src/load.ts), [`cache.ts`](../../modules/wiki/ui/src/cache.ts), [`recovery.ts`](../../modules/wiki/ui/src/recovery.ts), [`outage.ts`](../../modules/wiki/ui/src/outage.ts), [`feedback.ts`](../../modules/wiki/ui/src/feedback.ts), [`format.ts`](../../modules/wiki/ui/src/format.ts), [`status.ts`](../../modules/wiki/ui/src/status.ts), [`view-status.ts`](../../modules/wiki/ui/src/view-status.ts), [`view-home.ts`](../../modules/wiki/ui/src/view-home.ts), [`view-reader.ts`](../../modules/wiki/ui/src/view-reader.ts)
- **Selectors:** text `Not found`; text `Source unavailable`; text `Index unavailable`; text `Wiki unavailable`; text `Request rejected`; text `Something went wrong`; text `Retry`; text `Wiki settings`; class `wiki-notice-message`; class `wiki-notice-detail`; class `wiki-notice-code`; class `wiki-index-note`; attr `data-index-state`; text `Couldn’t verify the current index.`; text `Check status`; text `Reload page`
- **States:** Request rejected, Not found, Source unavailable, Index unavailable, Wiki unavailable and unexpected errors surface with context. Retry reads again. Settings needs the injected action. A missing page can offer Search and Back. Status distinguishes checking, not connected, unavailable, stale, indexing, ready and unknown. During eligible startup states, bounded status retries re-read local information. Check status requests no fetch or build. Topics, results and reading can show an index caveat. A newly usable or changed index can refresh scoped content. A cached read can stay visible with a warning and separate retry. The host can show an outage toast. When both page and backlinks fail from the same outage, the reader suppresses a duplicate empty-rail notice
- **Shared components:** Wiki Notice, Wiki StatusChip, Wiki Skeleton, shell toast
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

## Cross-cutting

### Wiki references provider

`wiki.references` · status **built** · evidence unverified

- **Entry points:** Cross-HQ search and an available link picker in Work or Social · Existing Wiki page reference → resolve and navigate · Separate reader action → Find in Work for the reverse direction
- **Source:** [`references.ts`](../../modules/wiki/app/src/references.ts), [`namespace.ts`](../../modules/wiki/contract/src/namespace.ts), [`reference-providers.ts`](../../apps/desktop/src/reference-providers.ts), [`references.ts`](../../apps/desktop/src/references.ts), [`PresentationShell.tsx`](../../apps/desktop/src/PresentationShell.tsx), [`view-work.ts`](../../modules/wiki/ui/src/view-work.ts), [`domain.ts`](../../modules/wiki/app/src/domain.ts)
- **Selectors:** text `bl`; text `appdev`; text `wiki-c1:`; text `Find in Work`; text `Snapshot is read-only.`
- **States:** Page references carry namespace and path. Their revision tracks page content. The provider reads search and page data. The referring record owns any saved link. The shell validates the reference and resolution before opening a page. Ineligible targets can leave a read-only notice. Back restores the origin, including Work item detail. A page opened with a return context omits Find in Work to preserve the existing return path. An independent reader can use the Work provider for a title search
- **Shared components:** ReferencePort
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

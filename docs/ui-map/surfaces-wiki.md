# HQ UI map › Wiki

The Wiki is a read-only reading and discovery surface over local repositories (namespaces `bl` BusinessLessons and `appdev` App Development, never merged). Destinations: `home`, `topics/<namespace>`, `search?q=<query>`, `page/<namespace>/<path>`. An unconfigured Wiki shows a single setup card and requests no content.

Each card is a surface. Fields: **Entry points** (how a user or another surface reaches it), **Destinations** (module-local route strings it accepts), **Source** (owning files), **Selectors** (stable handles: `name` = accessible name, `attr` = attribute, `class` = CSS class, `text` = visible text or title, `route`, `key` = storage key), **States**, **Keyboard**, **Shared components**, **Evidence** and, where they apply, **Missing / limits**. The same data, in machine-readable form, is in [`registry.json`](registry.json); the drift check in `apps/desktop/src/ui-map/ui-map.test.ts` keeps both honest. Evidence states are `unverified`, `verified`, `blocked` and `inconclusive`; a `verified` entry marked *(historical)* was observed on an earlier candidate and does not qualify the current source. Nothing in these cards was upgraded by running a check.

Existing detailed note: [wiki.md](wiki.md) (all entries unverified at the recovery candidate). Layout design: [Wiki design](../../modules/wiki/ui/design-20261103.md).

## Frame and setup

### Wiki domain frame

`wiki.frame` · status **built** · evidence unverified

- **Entry points:** Rail → Wiki (Ctrl/⌘+4); palette Go to → Wiki, Wiki namespaces and topics, Wiki query search; reference navigation to a wiki page; restored destination (`home`, `page/bl/<path>`, …)
- **Destinations:** `home`, `topics/<namespace>`, `search?q=<query>`, `page/<namespace>/<path>`
- **Source:** [`domain.ts`](../../modules/wiki/app/src/domain.ts), [`client.ts`](../../modules/wiki/app/src/client.ts), [`port.ts`](../../modules/wiki/app/src/port.ts), [`view.ts`](../../modules/wiki/ui/src/view.ts), [`chrome.ts`](../../modules/wiki/ui/src/chrome.ts), [`context.ts`](../../modules/wiki/ui/src/context.ts), [`destinations.ts`](../../modules/wiki/ui/src/destinations.ts), [`session.ts`](../../modules/wiki/ui/src/session.ts), [`wiki-view.css`](../../modules/wiki/ui/src/wiki-view.css), [`wiki-chrome.css`](../../modules/wiki/ui/src/wiki-chrome.css), [`wiki-domain.css`](../../modules/wiki/app/src/wiki-domain.css)
- **Selectors:** class `wiki-view`; class `wiki-topbar`; attr `aria-label': 'Wiki'`; text `Close navigation`; text `Wiki settings`; class `wiki-loading`; class `wiki-notice`
- **States:** Wiki owns scrolling (Design-style `fill` presentation); the shell keeps the Wiki mounted per project and domain; an unparseable restored destination opens Home with an inert notice that names the excerpt and reason; repository state (namespace) is kept separate from the logical destination; the sidebar is a drawer toggled by the Browse button (no splitter)
- **Keyboard:** `/` focuses search outside editing fields; the shell owns Ctrl/⌘K; Alt+arrow history keys within Wiki consume only a possible move, leaving history-edge shell return available
- **Shared components:** Button, StateView, toast, Skeleton
- **Evidence:** every entry on the recovery candidate (route, layout, keyboard, native): `unverified` — existing map states all Wiki entries unverified; historical W1/W2 captures are not imported
- **Note:** The Wiki UI is built from `createElement` helpers in `.ts` files (`h(...)`), so selectors are class names (`wiki-*`) and aria-labels rather than JSX attributes.
- **See also:** [Wiki reading and discovery (existing map)](wiki.md), [Wiki design](../../modules/wiki/ui/design-20261103.md)

### Wiki setup gate

`wiki.setup-gate` · status **built** · evidence unverified

- **Entry points:** First mount of the Wiki domain and every Check again
- **Source:** [`setup.ts`](../../modules/wiki/ui/src/setup.ts), [`status.ts`](../../modules/wiki/ui/src/status.ts), [`domain.ts`](../../modules/wiki/app/src/domain.ts), [`client.ts`](../../modules/wiki/app/src/client.ts), [`outage.ts`](../../modules/wiki/ui/src/outage.ts)
- **Selectors:** name `Set up the Wiki` (region); text `Set up the Wiki`; text `Checking Wiki setup…`; text `Check again`; text `Try again`; text `Open Settings`; attr `data-wiki-setup`; attr `data-code`; attr `data-reason`
- **States:** checking: busy status "Checking Wiki setup…" (no content is requested before the gate permits it); not configured: one card "Set up the Wiki" — no repository on this device — with Open Settings and Check again; unreachable / silent host: notice naming the error with Try again and Settings (Settings only when the shell supplied the route); ready: mounts the Wiki view
- **Shared components:** Button
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`
- **See also:** [Settings Local Wiki](surfaces-settings.md#settings-local-wiki)

### Wiki top bar and history

`wiki.topbar` · status **built** · evidence unverified

- **Entry points:** Top of the Wiki view
- **Source:** [`view-topbar.ts`](../../modules/wiki/ui/src/view-topbar.ts), [`view-history.ts`](../../modules/wiki/ui/src/view-history.ts), [`history.ts`](../../modules/wiki/ui/src/history.ts), [`view-combobox.ts`](../../modules/wiki/ui/src/view-combobox.ts), [`icons.ts`](../../modules/wiki/ui/src/icons.ts), [`wiki-chrome.css`](../../modules/wiki/ui/src/wiki-chrome.css)
- **Selectors:** name `Wiki navigation`; name `Breadcrumb` (navigation); name `Session history`; text `Browse`; text `Forward`; text `Back`; name `Home` (button); name `History` (button); class `wiki-topbar`; class `wiki-topbar-end`; class `wiki-searchbar`
- **States:** Home, Browse (opens the topic sidebar drawer), Back/Forward, a session history list and the search bar; disabled history controls keep focus and hover reasons; breadcrumb for the open page
- **Keyboard:** `/` focuses the search bar; Back/Forward and Alt+arrows restore visited logical destinations
- **Shared components:** Button
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

## Browse, search and read

### Wiki Home

`wiki.home` · status **built** · evidence unverified

- **Entry points:** Wiki → Home (destination `home`); palette Wiki Home
- **Destinations:** `home`
- **Source:** [`view-home.ts`](../../modules/wiki/ui/src/view-home.ts), [`view-sidebar.ts`](../../modules/wiki/ui/src/view-sidebar.ts), [`status.ts`](../../modules/wiki/ui/src/status.ts), [`wiki-home.css`](../../modules/wiki/ui/src/wiki-home.css)
- **Selectors:** text `Topics to explore`; text `Recently opened`; text `Try again`; name `Repositories` (list); name `Topics to explore` (region); name `Recently opened` (region); class `wiki-home-heading`; class `wiki-cards`; class `wiki-card`; class `wiki-card-title`
- **States:** configured Home: repository status, recently opened pages and topic discovery cards; loading rows; load failure with Try again while earlier data stays; a repository status shape plus words (never colour alone)
- **Shared components:** Skeleton, InlineNotice
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Wiki topics browser

`wiki.topics` · status **built** · evidence unverified

- **Entry points:** Palette Wiki namespaces or topics; Browse drawer; Home topic cards
- **Destinations:** `topics/bl`, `topics/appdev`
- **Source:** [`view-topics.ts`](../../modules/wiki/ui/src/view-topics.ts), [`topic-tree.ts`](../../modules/wiki/ui/src/topic-tree.ts), [`view-sidebar.ts`](../../modules/wiki/ui/src/view-sidebar.ts), [`destinations.ts`](../../modules/wiki/ui/src/destinations.ts), [`wiki-topics.css`](../../modules/wiki/ui/src/wiki-topics.css)
- **Selectors:** name `Topics` (region); name `Repository` (group); name `Filter topics`; text `Filter topics`; class `wiki-topics`; class `wiki-topic-tree`; class `wiki-topic-page-button`; class `wiki-topics-count`; class `wiki-topics-loading`; attr `` aria-label': `${expanded ? 'Collapse' : 'Expand' ``
- **States:** namespaces: BusinessLessons (`bl`) and App Development (`appdev`); records never merge across namespaces; filter by topic, title or path; expand and collapse branches; open a page; loading skeleton; empty and failure states with retry
- **Keyboard:** tree: Arrow keys, Home/End move focus; Escape clears the filter
- **Shared components:** Skeleton
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Wiki search

`wiki.search` · status **built** · evidence unverified

- **Entry points:** Wiki search bar (`/`); palette Wiki query; destination `search?q=<query>`
- **Destinations:** `search?q=<query>`
- **Source:** [`view-combobox.ts`](../../modules/wiki/ui/src/view-combobox.ts), [`view-search.ts`](../../modules/wiki/ui/src/view-search.ts), [`search-data.ts`](../../modules/wiki/ui/src/search-data.ts), [`common.ts`](../../modules/wiki/ui/src/common.ts), [`wiki-search.css`](../../modules/wiki/ui/src/wiki-search.css)
- **Selectors:** name `Search the Wiki` (combobox); name `Search suggestions` (listbox); name `Search results` (region); name `Search query`; name `Disambiguation`; text `Search the Wiki`; text `Search titles`; class `wiki-searchbar`; class `wiki-suggest-list`; class `wiki-suggest-item`; class `wiki-hit-folder`
- **States:** combobox with live suggestions; choosing a suggestion opens it, committing opens full results; namespace filters; an ambiguous candidate opens a "Disambiguation" choice list; no results, loading and index-unavailable states; Back restores the logical destination; no work is launched
- **Keyboard:** `/` focuses the bar; Up/Down move through suggestions; Enter commits; Escape closes the list
- **Shared components:** Skeleton
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Wiki reader

`wiki.reader` · status **built** · evidence unverified

- **Entry points:** Open a page from Home, topics, search, a backlink or an out-link; reference navigation; destination `page/<namespace>/<path>`
- **Destinations:** `page/bl/<path>`, `page/appdev/<path>`
- **Source:** [`view-reader.ts`](../../modules/wiki/ui/src/view-reader.ts), [`render-ast.ts`](../../modules/wiki/ui/src/render-ast.ts), [`view-outline.ts`](../../modules/wiki/ui/src/view-outline.ts), [`view-links.ts`](../../modules/wiki/ui/src/view-links.ts), [`view-preview.ts`](../../modules/wiki/ui/src/view-preview.ts), [`reader-model.ts`](../../modules/wiki/ui/src/reader-model.ts), [`wiki-reader.css`](../../modules/wiki/ui/src/wiki-reader.css)
- **Selectors:** name `Reader`; name `Page context`; name `Properties` (region); name `Provenance`; name `On this page` (navigation); name `Links from this page` (region); name `Backlinks` (region); class `wiki-article-body`; class `wiki-page-title`; class `wiki-provenance`; class `wiki-linklist`; class `wiki-preview-body`
- **States:** title, properties, provenance, outline ("On this page"), backlinks and out-links; a page link opens the reader; an ambiguous link opens choices; missing or external link text stays inert; link previews with excerpt, path and via fields (older provider responses keep fallbacks); loading skeleton; not found offers search and eligible Back; cached article remains while a failed refresh shows an inline notice
- **Keyboard:** outline and link lists are focusable lists; Alt+arrows history keys as in the top bar
- **Shared components:** InlineNotice, Skeleton
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

### Wiki loading, failure and cache states

`wiki.recovery` · status **built** · evidence unverified

- **Entry points:** Shared by Home, search, topics and the reader
- **Source:** [`load.ts`](../../modules/wiki/ui/src/load.ts), [`cache.ts`](../../modules/wiki/ui/src/cache.ts), [`recovery.ts`](../../modules/wiki/ui/src/recovery.ts), [`outage.ts`](../../modules/wiki/ui/src/outage.ts), [`feedback.ts`](../../modules/wiki/ui/src/feedback.ts), [`format.ts`](../../modules/wiki/ui/src/format.ts)
- **Selectors:** text `Not found`; text `Source unavailable`; text `Index unavailable`; text `Wiki unavailable`; text `Request rejected`; text `Something went wrong`; text `Retry`; text `Wiki settings`; class `wiki-notice-message`; class `wiki-notice-detail`; class `wiki-notice-code`
- **States:** error titles: Request rejected, Not found, Source unavailable, Index unavailable, Wiki unavailable, Something went wrong; Retry reads again; the cached article stays while an inline notice explains a failed refresh; Settings action appears only when the shell injected the route; a silent host (no response) shows the outage notice
- **Shared components:** InlineNotice, Button
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

## Cross-cutting

### Wiki references provider

`wiki.references` · status **built** · evidence unverified

- **Entry points:** Palette cross-HQ search; reference navigation; Social and Work link chips
- **Source:** [`references.ts`](../../modules/wiki/app/src/references.ts), [`namespace.ts`](../../modules/wiki/contract/src/namespace.ts), [`reference-providers.ts`](../../apps/desktop/src/reference-providers.ts)
- **Selectors:** text `bl`; text `appdev`; text `hq.wiki.source/v1`
- **States:** envelopes name a namespace and page path and resolve to `page/<namespace>/<path>`; unavailable targets keep the envelope and show a read-only notice
- **Shared components:** ReferencePort
- **Evidence:** entry points, states and selectors derived from source (no check run): `unverified`

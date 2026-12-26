# Shared disclosure navigation (source-only)

In the [desktop shell](../../apps/desktop/src/PresentationShell.tsx), the [rail](../../apps/desktop/src/shell/Rail.tsx) uses `DisclosureNav` in both the expanded column and the narrow Navigation sheet. The [primary navigation model](../../apps/desktop/src/navigation/primary.ts) combines Design’s project-bound source with Social sections, Work pages and Wiki home and topics. A disclosure changes which rows are visible. Activating a destination changes the page.

| Start | Action and expected result | Return |
| --- | --- | --- |
| Desktop, wide window | Expand Design → Inspiration → Components. Tokens and Motion appear as fixed children. Choose one to update the breadcrumb and current row. | Collapse the group, then change location to reveal the new current row. |
| Width below 1000 px | Open navigation or press Right on a domain. The full tree opens over an inert workspace. | Escape restores the opener. A page choice moves focus to the workspace. Widening restores the saved rail width. |
| A Work item or Wiki page | Check the Work page behind the item or the Wiki page’s namespace. Search has no current Wiki row. | Use Back for a reference trail. Choosing a domain directly clears that trail. |
| Settings | The module stays mounted and hidden. The title bar takes over Back. | Close Settings to uncover the module. |

The [section host](../../apps/desktop/src/shell/section-navigation.tsx)
subscribes to the mounted module. Expanding another branch only shows its
static rows. Work publishes Inbox and Review counts and routes capture and
undo keys. Social adds draft and run counts, Unsaved or Live, and keeps Brand
in the domain. Wiki can replace its static branch with repository status,
recent pages and Settings. Selecting a page dismisses the narrow sheet.
Settings suppresses these live contributions and the [setup launcher](getting-started.md).

Design yields its own sidebar through the [host context](design-chrome.md#hosted-mode).
The restricted browser preview supplies neither the Design tree nor Wiki pages.
These journeys are **unverified**. Use an isolated fixture.

## Find saved work

Open [Search HQ and commands](surfaces-shell.md#command-palette) with Ctrl/⌘K.
After two characters, [search](../../apps/desktop/src/design-search.ts) can
show saved projects and exact versions before slower providers answer.
Social, Work and Wiki are read separately, so a slow one never holds back the
others.
A version matches its title, project name or ordinal. Requests and references
use the scoped Design link search. Commands remain available when a provider
fails. Check for coverage messages even with results, especially in sample
mode, for a partial read or after a timeout.

Select a saved result. [Quick Open](../../modules/design/app/compose/quick-open.ts)
validates the project and version before showing Projects. A stale choice can
leave the palette open with a reason. A named Settings result instead reapplies
its target even on a repeat visit. A reference result can establish a Back
destination. A saved-project selection and a reference have different return paths.

## Interface and control map

| Surface | Primitive responsibility | Injecting owner responsibility |
| --- | --- | --- |
| `NavNode` | ID, label, destination or group, decorative icon, tag/count, children/lazy flag and optional loading/error/stale text | Stable IDs, safe display data, real destination grammar and capability meaning |
| `DisclosureNav` | Named nav with nested lists; destination buttons separate from chevron disclosure buttons; group-only disclosure button | `projectId`, nodes, current destination, `onNavigate`; no work is started by the primitive |
| Current item | Exact destination match by default; explicit `currentId` overrides; null means no current item; current control gets `aria-current=page`, ancestors get visible “Contains current page” text | Effective route/preference resolution through an injected source, when needed; no prefix or route parsing is invented |
| Expansion | Local session-only state by default; optional controlled `expansion` and `onExpansionChange`; ancestors expand once when effective location changes, later manual collapse persists | Controlled owners must accept reconciliation callbacks as well as manual changes; supply `locationKey` when effective location changes behind a bare route |
| Project switch | Expansion resets across project identity; invalid/removed expansion IDs are discarded | Opaque project ID of at most 128 characters; location key of at most 1,024 characters; longer state keys are rejected |
| Source metadata | `useDomainNavSource(source, projectId)` subscribes only to the supplied source/project; null is idle; changed binding exposes no old-project rows; late notifications are ignored; cleanup unsubscribes | A synchronous metadata-only `getSnapshot`, atomic `subscribe` returning a reliable unsubscribe, project-bound loading/cancellation and error custody |
| Source current/lazy methods | Interfaces expose `currentId(projectId, destination)` and optional `activate(projectId, nodeId)`; neither is called implicitly | Call current resolution with appropriate error handling; wire deliberate `onExpand` to lazy loading only when authorized. Current-item background loading is also an external owner decision |
| Source states | Hook reports idle/loading/ready/error; read/subscription errors clear the snapshot. Nav supports loading/error/stale messaging, and per-node status descriptions | Choose honest stale/loading/error wording. Retaining stale data is an explicit source policy, never a claim that it is current |
| Host context | Defaults false without explicit opt-in | Design opts in through its navigation source. Work, Social and Wiki publish through the separate section host. Standalone compositions retain local navigation. |
| `CompactNav` kit variant | Controlled `open`, owned labelled trigger, inline 232px flyout bounded by the viewport, scrim, contained focus, Escape/close and trigger restoration | Unused by the desktop rail. `onOpenChange`, `onNavigate` and `onWorkspaceFocus`; mount outside clipping/transform ancestors and make background content inert as appropriate for the host's modal composition |

The source hook does not own a provider or execute `activate`. A subscription
must not attach then throw before returning its cleanup. Returning an unsubscribe
is the source contract; thrown or incomplete cleanup cannot be repaired by the
primitive. Snapshot nodes should be immutable between notifications; replace the
array when directly supplying changed props. Pass `limited={snapshot.model.limited}`
with the hook's sanitized nodes to preserve its completeness warning. No app persistence is written.

In the separate `CompactNav` fixture, destination activation calls injected navigation, requests
close, restores the trigger when the controlled host closes/unmounts the flyout,
then requests workspace focus. The workspace callback can move focus from the
restored trigger. Escape, scrim and Close navigation restore the trigger without
requesting workspace focus. A host that declines a controlled close also delays
that workspace request. The primitive adds no Portal or global shortcut handler.

## Keyboard and data bounds

Natural Tab visits destination and disclosure buttons separately. Up/Down move
between visible actionable rows; Home/End move to the first/last row. Right
expands a closed group or focuses its first child when open. Left collapses an
open group or focuses its parent. Enter/Space retain native button behavior.
Modified chords are left to the host. A collapse or snapshot removal that hides
the focused descendant recovers focus to the nearest surviving ancestor, then
the first available row, or the nav container when none survives. Focus already
moved outside the nav is not reclaimed by this recovery.

`buildNavModel` examines at most 512 nodes and eight levels. IDs are unique,
1–128 characters matching `[A-Za-z0-9][A-Za-z0-9._:-]*`; labels have at most 256
characters and destinations at most 512. Invalid/duplicate entries are omitted;
depth/size overflow is limited and reported. Cycles terminate through duplicate
and depth checks. Tags/status text and counts are bounded; expansion IDs are
deduplicated, bounded and restricted to surviving branches. A limited snapshot
shows “Some navigation entries are unavailable” rather than implying a complete
catalog. ReactNode icons are trusted caller-owned decorative content.

## Verification map

| Test file | Injected journey / regression protected | Evidence |
| --- | --- | --- |
| `nav-state.test.ts` | Exact/effective current matching; once-per-location expansion and manual collapse; project isolation; removed IDs; focus ancestor selection; malformed, duplicate, cyclic, deep and wide inputs | Authored pure Node assertions; execution unverified |
| `nav.test.tsx` | Independent toggle/navigation; list and aria relations; natural Tab, Enter/Space and row arrows; controlled collapse/removal focus; source refresh after manual collapse; lazy and error/loading/stale disclosure | Authored DOM assertions; execution unverified |
| `nav.test.tsx` | Compact Escape/scrim/selection, Tab containment, nested access, trigger restoration, workspace callback and unmount cleanup | Authored DOM assertions; execution unverified |
| `nav.test.tsx` | Fake-source project/replacement unsubscribe, ignored late notification, read/subscription error, no activation and default-off context | Authored DOM assertions; execution unverified |
| Desktop rail and Navigation sheet | Wide and narrow widths, long labels, text stress, light/dark/system, forced colors, focus and screen reader | Unverified. CompactNav fixture assertions cover a different flyout. |

Foundation's existing Node/DOM globs discover these tests. Fixtures use no real
provider, service, project store or persisted state. DOM fixtures clean up after
each test; source fixtures dispose subscriptions on unmount. No local tests or
builds ran for this source capsule and no test skips were added. GitHub execution
must qualify the exact published head. The fixture results do not qualify desktop navigation, gallery delivery or native behavior.

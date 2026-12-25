# renderer findings (sub-agent `renderer`)

effort value: xhigh (from `echo "$CLAUDE_EFFORT"`)

Worktree /home/user/hq-wt/renderer at 44199ee. Status: phase 1 done, nothing fixed. Failing tests are uncommitted in that worktree and saved as scratchpad/renderer/repro.patch.

## Proved findings

### renderer-1 (medium) Ctrl+K never shows Wiki pages whose text matches; it says there are none

- Where: apps/desktop/src/navigation/search.ts:118 (`rank(candidates, text)` in buildGroups), fed by modules/wiki/app/src/references.ts:161 `find`.
- Trigger: type in the palette a word that is in a Wiki page's text but not its title.
- Effect: Wiki search is full text and returns the page. The palette then re-ranks by title only, and `rank` discards every row whose title lacks the words. The user sees only the "Search Wiki for ..." row. The Wiki provider has already read and hashed every hit (one getPage each, up to 20) for nothing. The Work and Social link picker shows the same results correctly for the same word.
- Evidence: failing test added to apps/desktop/src/wiki-references.integration.test.tsx ("lists Wiki pages in the palette when only their text matches"), real App and real Wiki runtime over the synthetic corpus. The existing test in that file gets 2 results for `quokkaharbor` from the link picker.
  `TMPDIR=/dev/shm VITEST_MAX_WORKERS=2 node_modules/.bin/vitest run apps/desktop/src/wiki-references.integration.test.tsx -t "only their text matches"`
  -> `expected 'Search Wiki for "quokkaharbor"' to match /Retry Policy/u`, after at least 2 getPage calls were seen.
- Strongest counter-argument: the title filter is deliberate for results of the PREVIOUS query, which stay on screen while the next search runs (search.test.tsx "drops previous results that no longer match"). The Wiki fallback row also still reaches the pages. But nothing says answered results should be dropped, and the filter cannot tell the two cases apart.
- Smallest fix: tell buildGroups whether the results answer the current query (search status `done`). When they do, keep provider rows that miss the title after the ones that match, in provider order. Keep today's filter while pending.
- Files: apps/desktop/src/navigation/search.ts, CommandPalette.tsx, their tests, docs/ui-map/surfaces-shell.md + registry.json (shell.command-palette states).
- Near open PR 329 (design-search.ts, search per area). The fix does not need design-search.ts.

### renderer-2 (medium) A Social save that finishes late pulls the user out of the area they moved to

- Where: apps/desktop/src/PresentationShell.tsx, module `navigate` prop (about line 394-402): `navigate(previous, state.domain, destination)` uses the domain from the render that made the callback, and nothing checks that this domain is still on screen. Real late caller: modules/social/content/DraftEditor.tsx:99-104 (`await session.saveEditor` then `onSaved`) -> Library.tsx:258 -> `navigate('library/<id>')`. saveAsCopy (line 121) does the same.
- Trigger: save a new Social draft (or a copy), go to Work before the service answers.
- Effect: when the save lands, HQ switches from Work back to Social on its own, in the middle of whatever the user is doing. It also cancels a link being opened and closes a review capture.
- Evidence: failing test apps/desktop/src/renderer-repro-social.test.tsx, real App and real Social module over the wire stub with the save held back.
  `TMPDIR=/dev/shm VITEST_MAX_WORKERS=2 node_modules/.bin/vitest run apps/desktop/src/renderer-repro-social.test.tsx`
  -> expected { work: 'page', social: null }, received { work: null, social: 'page' }.
- Strongest counter-argument: the save usually answers in milliseconds, and going to the saved draft is right if the user is still in Social. But DraftEditor already plans for the editor being closed first (it shows a "Saved" toast then), so the case is expected, and the toast is the intended notice.
- Smallest fix: in the shell, when the calling module's domain is no longer on screen, only update that domain's remembered destination (library/new -> library/<id>) and leave the domain, open links and capture alone. It covers every module.
- Files: apps/desktop/src/PresentationShell.tsx (perhaps state.ts), one App test. No visible UI text changes; check the docs/ui-map/navigation.md wording.
- No open PR touches this region. PRs 313 and 315 edit DraftEditor.tsx but keep `onSaved?.(saved.id)`.

### renderer-3 (medium) One area with many matches hides every other area in "Link to..."

- Where: apps/desktop/src/references.ts `find` (`if (found.size >= scope.limit) return [...]` inside the loop over providers). Order is Design, Social, Work, Wiki.
- Trigger: a search word that appears in 30 or more Social titles (drafts, runs and brands all count).
- Effect: the link picker lists 30 Social rows and never asks Work or Wiki. A Work card whose title is exactly the word cannot be found or linked, and nothing says the list is cut short. An empty search box behaves the same way: only the first area shows.
- Evidence: failing test H in packages/hq-ui/test/renderer-repro-picker.test.tsx, real createReferencePort, 40 Social matches and one exact Work match, limit 30.
  `TMPDIR=/dev/shm VITEST_MAX_WORKERS=2 node_modules/.bin/vitest run packages/hq-ui/test/renderer-repro-picker.test.tsx`
  -> `expected [ 'Blend note 0', ...(29) ] to include 'Blend'`
- Strongest counter-argument: it needs a large workspace, and a more exact word narrows it, except when the wanted title is itself the short word. PR 329 fixes the same cause for the palette only, and says the pickers still ask the areas in turn.
- Smallest fix: ask the providers at the same time, each up to the limit, then fill the list in turns (one from each area) up to the limit. This also stops a slow Social service holding back Work and Wiki in the picker.
- Files: apps/desktop/src/references.ts, references.test.ts. Near PR 329 (it changes references.test.ts and design-search.ts, not references.ts).

### renderer-4 (low) The link picker runs a full search in every area on every keystroke

- Where: packages/hq-ui/src/references/LinkPicker.tsx:33-49, the effect on `query` has no delay. The palette waits 150 ms.
- Trigger: type in "Link to..." on a Work card or Social draft.
- Effect: 12 letters start 12 searches. Each one reads the whole Social workspace, the whole Work state, and up to 30 Wiki pages with a hash each. Older searches keep running; only their answers are ignored.
- Evidence: test F in the same file (80 ms between keys): `expected 12 to be less than or equal to 2`. Counted port.find calls, not service time.
- Strongest counter-argument: the services are local and small workspaces answer quickly.
- Smallest fix: wait 150 ms before a changed query is searched (none for the first list or Retry). Files: LinkPicker.tsx, its test, docs/ui-map/surfaces-shell.md or references entry + registry.json. No open PR touches it.

### renderer-5 (medium on macOS) Keys that belong to an IME act on HQ dialogs

- Where: packages/hq-ui/src/components/modal.ts handleModalKeyDown (Escape), packages/hq-ui/src/references/LinkPicker.tsx:62-69 (arrows, Enter), packages/hq-ui/src/components/Popover.tsx onPanelKeyDown, apps/desktop/src/settings/parts.tsx:160 closeOnEscape.
- Trigger: typing Japanese, Chinese or Korean. Escape to cancel the candidate list closes the whole dialog; arrow then Enter to pick a candidate links the highlighted result.
- Effect: dialogs with text fields close and lose what was typed, and the link picker can save a link nobody chose.
- Evidence: test D in apps/desktop/src/renderer-repro.test.tsx (dialog gone after Escape with isComposing) and test G in packages/hq-ui/test/renderer-repro-picker.test.tsx (`expected "vi.fn()" to not be called at all, but actually been called 1 times`).
- Not proved: these are synthetic events. No real IME was run. On Windows Chromium normally reports the key as "Process", so the effect should be limited to macOS; that is from knowledge, not measured here.
- Strongest counter-argument: only IME users on macOS. But about 30 other handlers here already check isComposing, including the palette and shell shortcuts, so the kit is the gap.
- Smallest fix: return early on `event.nativeEvent.isComposing` in those four handlers. No open PR touches them.

### renderer-6 (low to medium) Rechecking a source with the keyboard loses focus and leaves the Sources panel stuck open

- Where: apps/desktop/src/Connections.tsx:25, `disabled={busy || status.text === 'Checking…'}` on the focused button. shell/SourcesStatus.tsx only hears Escape and blur inside the panel.
- Trigger: top bar Sources, Tab to "Recheck Social", Enter.
- Effect: the browser drops focus to the page body when the button is disabled. It does not come back when the check ends, and Escape no longer closes the panel.
- Evidence: real Chromium on the production build, `$S/bin/heavy node $S/renderer/focus.cjs`:
  `tab: Recheck Social...` / `during recheck: BODY | open true` / `after recheck: BODY | open true` / `after Escape: open true focus BODY`. (happy-dom does not show it.)
- Strongest counter-argument: a click outside still closes the panel, and mouse users see nothing wrong. But the kit's `busy` prop exists for this ("keeps focus and ignores activation while work is in progress") and the Settings buttons already use that pattern.
- Smallest fix: `busy` on the button being checked, `disabled` only on the others. Note: Connections.test.tsx asserts `.disabled` on the button being checked (two places). Those lines would have to change to aria-busy plus "a second click does nothing", so this is a deliberate test change for the lead to accept.
- Files: Connections.tsx, Connections.test.tsx, docs/ui-map/surfaces-shell.md + registry.json. PR 322 changes settings/DataSources.tsx, not this file.

### renderer-7 (low) Ctrl+, pressed again inside Settings loses the place to return to

- Where: apps/desktop/src/PresentationShell.tsx:126-131, openSettings overwrites `settingsOpener` with whatever has focus, also when Settings is already open.
- Trigger: open Settings from any control or text field, press Ctrl+, again (or run a Settings command from the palette while in Settings), then close Settings.
- Effect: focus lands on the page body, not on the control or draft field the user came from.
- Evidence: test A in apps/desktop/src/renderer-repro.test.tsx fails, control test A0 passes. In Chromium (focus.cjs): `settings twice then Escape: ... focus BODY`; `control, once: focus Search HQ and commands`.
- Strongest counter-argument: opening Settings twice is unusual, and nothing is lost but the focus position. Going to Overview on a repeat request is documented and is not part of this finding.
- Smallest fix: only record the opener when Settings is not already open. Files: PresentationShell.tsx, App.settings.test.tsx.

### renderer-8 (medium) HQ links on a Work card stop opening after the card has been open for five minutes

- Where: modules/work/detail/HqLinks.tsx:40-50 checks each link once per card (effect on `[port, key]`). packages/hq-ui/src/references/freshness.ts and ReferenceChip.tsx:25 then treat the answer as out of date after 5 minutes: status "Unknown", Open disabled.
- Trigger: leave a card open for more than five minutes, then try to open one of its links.
- Effect: every link reads "Unknown" and Open is disabled. Nothing checks again and the card has no control to do so; the user has to close and reopen it. Social has a "Check references" button for this.
- Evidence: failing test K, apps/desktop/src/renderer-repro-expiry.test.tsx, the real CardDetail mounted without `now`, as the desktop does.
  `TMPDIR=/dev/shm VITEST_MAX_WORKERS=2 node_modules/.bin/vitest run apps/desktop/src/renderer-repro-expiry.test.tsx`
  -> `early: available disabled=false resolves=1`, `late: unknown disabled=true resolves=1`, `controls: []`.
- Strongest counter-argument: the five-minute limit is deliberate, so old answers are not trusted. But the shell's own `open` checks the link again before it navigates, and a dead end is not the purpose of the limit.
- Smallest fix: HqLinks checks its links again once the oldest answer passes the limit. (Leave the kit rule alone.)
- Files: modules/work/detail/HqLinks.tsx and a Work test. That file is in the WORK area, not mine. PR 313 also adds 9 lines to it. docs/ui-map/surfaces-work.md + registry.json.

### renderer-9 (low) A link that was just checked shows "Unknown" and cannot be opened for up to one second

- Where: packages/hq-ui/src/references/freshness.ts:6-14, 19. The clock is a value that ticks once a second, and an answer newer than the last tick counts as invalid (`observed <= now`).
- Trigger: open a card with links, or add one.
- Effect: the answer has arrived, but the chip stays "Unknown" with Open disabled until the next tick (0 to 1 s, half a second on average).
- Evidence: failing test I in packages/hq-ui/test/renderer-repro-freshness.test.tsx: `unknown disabled=true` at 0 ms and 850 ms, `available disabled=false` at 950 ms.
- Strongest counter-argument: it heals within a second.
- Smallest fix: read the current time when rendering and keep the timer only to re-render. Files: freshness.ts and a kit test. Near PR 329 (Work clock), which does not touch this file.

### renderer-10 (low) Alt+Left (Back) changes a tab or option instead of going back

- Where: packages/hq-ui/src/components/Tabs.tsx:83, SegmentedControl.tsx:46, choice.tsx:154, Splitter.tsx:72; apps/desktop/src/shell/AppearanceControl.tsx:21, appearance/ThemeTiles.tsx:40, PaletteSettings.tsx:155, ServiceSettings.tsx:89. They act on arrow keys whatever modifiers are held.
- Trigger: Windows or Linux, follow a link so that Back shows, focus on tabs or a segmented control, press Alt+Left.
- Effect: the control changes value and marks the key handled, so Back does nothing.
- Evidence: failing test J, same file, for Tabs and SegmentedControl: expected back 1 / change 0, received back 0 / change 1. The other places were only read, not run.
- Strongest counter-argument: the Back pill still works with the mouse. Rail and DisclosureNav already ignore modified arrows, so the others are the odd ones out.
- Smallest fix: return early when Alt, Ctrl or Meta is held. Files: the ones above plus tests.

## Disproved or dropped

- A dialog left open under Settings disables shell shortcuts: true in a stub, but nothing in the app opens Settings while a module dialog is open. Dropped.
- 10 s limit on a wiki `recheck`: wiki-runtime.mts answers at once with "indexing" (wiki-runtime.test.ts:177), so the limit is not reached. Dropped.
- Palette selection jumping to the row under a resting mouse: not seen in Chromium (hover.cjs, 14 arrow presses, same rows with and without the mouse over the list).
- Shell shortcuts ignored just after the palette closes: Ctrl+1 works from 0 ms on (hover.cjs).
- Palette speed: 7.9 ms of main thread per key, 2.9 ms per arrow; `rank` over 2,048 saved items (the cap) takes 12 to 34 ms, once per settled search. Not worth changing.
- Idle work: 0.65 ms of main thread in 5 s idle on the example workspace. No polling re-render cost seen there.
- Rail drag: 29 ms per step with 13 cards, of which 7 ms is script and 14 ms layout. Mostly the layout itself. Dropped.
- Corrupt, old or blocked saved preferences: 18 keys x 20 bad values, 360 loads in Chromium, no page error, no blank shell, no stopped module (fuzz.cjs). HQ also starts and switches areas when localStorage throws.
- Rail, Settings and palette outside the error boundary: true, but no input was found that makes them throw. Dropped.
- Startup bundle: 1.74 MB of JavaScript loads whichever area opens first, Design included. Evaluating it takes 32 ms (median of 5, trace.cjs) and first paint is about 200 to 300 ms on this shared machine, so splitting it is not worth it.
- Late Jones catalog date (`observedAt` is always "now"): no freshness decision found that uses it.

## Suspected, not proved, not dropped

- PresentationShell.tsx layout effect on `[references, design, settingsOpen]` cancels a link that is still opening when the Design project state changes, with no notice. Read only; no way to trigger it was found.
- React.lazy after a failed load: "Try again" in ErrorBoundary would fail again. Not tested.

## Not covered

- A real IME, macOS, Windows and the packaged Electron window. Browser checks used headless Chromium on the renderer build with stubbed services.
- Large boards in the performance runs (the example workspace has 13 cards), and memory growth over long sessions.
- apps/desktop/src/preview and preview/ (restricted browser preview): only built and loaded, not reviewed. palettes.ts, contrast.ts, tokens and most CSS: not reviewed.
- TimeGrid was read in full; its drag behaviour was not run in a browser.
- No typecheck and no full suite were run. Nothing in the app was changed.

# Studio board native smoke

Opt in from a clean HQ checkout with a fresh desktop build, Node 24.19.0
and the pinned Electron executable already present. Use the
[native acceptance prerequisites](../README.md) for a macOS GUI session or
Linux with Xvfb and bubblewrap. Nothing is installed or built by the runner.

```sh
node tests/acceptance/studio-board/run.mjs --evidence "$HOME/hq-evidence/studio-board" --size 1440x900 --theme light
```

Use a dedicated absolute path outside the checkout, with real, privately
owned directories. Run serially. Each invocation gets a unique evidence
directory and fresh profile. For the full matrix run both `1440x900` and
`760x560` with each of `light` and `dark`. Defaults are wide and light.
Sizes describe the renderer viewport in CSS pixels at scale 1. The runner
emulates system appearance and reduced motion.

1. Start empty. Draw two fictional ferry screens locally and publish
   `tideline-r1` through the Studio build producer. While HQ is closed,
   provision only its temporary folder selection. Native picker interaction
   is outside this smoke. No real source, service config or login is used.
2. Add & sync Tideline. Place each saved version from Projects. Move, resize
   and rename the second frame, then check Fit all against both saved frames.
3. Play from the second frame, restart playback, advance and save the named
   flow. Comment on the midday sailing and inspect the local unsent request.
4. Quit and reopen the same profile. Check the board and all saved documents.
   Publish the changed timetable as `tideline-r2`. Refresh twice. Expect one
   new version, no duplicates and the original flow, pixels and comment intact.

The runner uses the acceptance CDP connection for mouse and keyboard input
and the read-only operations of the desktop bridges for verification. It
never freezes or sends a request. This exercises static capture playback.

Require exit zero, `report.json` with `outcome` equal to `passed`, successful
cleanup, matching build digests and a `.closure.json` status of `complete`.
Review the numbered screenshots, original `source-*.png` images, decoded
pixel hashes, step timings, saved records and fit measurements in the printed
directory. Build freshness uses source timestamps. Retain build provenance
separately. A refused storage check, missing evidence or incomplete cleanup
cannot qualify a run. The three-minute journey deadline and interrupts stop
further steps. The runtime closes its own resources and removes only its
disposable run directory. Keep evidence private.

## Detailed editing journey

Run this separately under the same prerequisites and evidence rules. Choose
at most one of `--edit`, `--visual`, `--direct` and `--review`. Omit all four
for the original 15-step smoke, including comments and refresh.

```sh
node tests/acceptance/studio-board/run.mjs --edit --evidence "$HOME/hq-evidence/studio-board" --size 1440x900 --theme light
```

After placing the two synthetic captures, the runner box-selects both frames,
groups them in an artboard, waits for the save and clicks **Undo**. It checks
the restored arrangement against the original. It then saves the walkthrough,
links Harbor to Crossings over the sun, reopens the same hotspot and redraws
it over **See crossings**. Both saves must change only the named flow.

The player must register a miss on the sun and stay on Harbor. A pointer click
on **See crossings** must follow the saved link to the Crossings capture.
After restarting HQ, the runner compares the stored documents and revisions,
checks the reopened board and repeats both clicks on the pinned pixels.

For this run look for `hq.studio-board-edit/v1` in `report.json`. Compare
`grouped` with the restored board in `saved`, and the first hotspot in
`created` with its adjusted rectangle in `saved.flows`. Check `play` and
`replay` for both pointer positions and the `entered`, `navigated` history.
Review the numbered editor, miss, destination and reopened board screenshots.

## Direct editing from Canvas

Run each size and theme separately with the same private evidence and desktop
prerequisites. The native keyboard driver must support F2.

```sh
node tests/acceptance/studio-board/run.mjs --direct --evidence "$HOME/hq-evidence/studio-direct" --size 1440x900 --theme light
node tests/acceptance/studio-board/run.mjs --direct --evidence "$HOME/hq-evidence/studio-direct" --size 760x560 --theme dark
```

After placing Harbor and Crossings, the runner pans Crossings partway off
Canvas and checks that its F2 editor stays inside the board. Enter saves
**Midday boats** once. Escape cancels another rename. A marquee selects the
two frames for **Group** and **Ungroup** in the selection strip. Two toolbar
Undos must restore the group and then the exact renamed arrangement. Each
edit advances only the board revision.

A plain click narrows the selection to Crossings. Tab and Enter open
**Visual edit** directly. The runner saves **Pier 4** over the midday row,
tabs to **Back to canvas** and presses Escape. Focus must return to
**Visual edit** with the same frame selected. After restarting HQ, it checks
the saved selection and label, dismisses a fresh mockup and reopens mark A.
The journey uses no player, Planner, live site, request or send.

In the `hq.studio-board-direct/v1` report, inspect `caption`, `hits`, `tabs`
and the numbered screenshots at both widths. Compare `placed`, `renamed`,
`grouped`, `ungrouped` and `undos` with `saved.board`. Check `comment` against the one
record in `saved.marks` and the original Crossings pixels in `decoded`.
`saved.flows`, `saved.requests`, `saved.outbox` and `saved.receipts` must be empty.

## Visual edit from the player

Run separately with the same private evidence and desktop prerequisites.

```sh
node tests/acceptance/studio-board/run.mjs --visual --evidence "$HOME/hq-evidence/studio-visual" --size 1440x900 --theme light
```

From the Crossings card, the runner plays the saved screen and opens
**Comment → Visual edit** inside the walkthrough. It draws over the midday
row, types **Pier 4** one key at a time and tabs to Size. In **Compare
capture** it holds Left Arrow while checking that **Original** shows the
exact capture without overlays, with editing and saving disabled. Right
Arrow returns to **Mockup**.

After saving, the runner restarts HQ before creating a request. It reopens
mark A through the player, checks the restored text and patch position,
and changes the last digit to **Pier 5**. Only the original mark's note
should change. The runner opens the updated local draft in Requests, checks
that nothing was sent, restarts again and repeats the refresh and pinned
replay checks.

In the `hq.studio-board-visual/v1` report, compare `initialMark` with
`saved.marks[0]` and inspect `saved.requests`, `saved.outbox` and
`saved.receipts`. Match `comparisons` and `decoded` to the first, reopened
and updated screenshots. This journey uses no Planner or live website.

## Plan a saved Design review in Work

Use a clean, freshly built candidate and the same admission, private evidence
and shutdown checks above. This separate manual trial also needs Python 3.13.5
as `python3` on PATH. Run it serially in each size and theme.

```sh
node tests/acceptance/studio-board/run.mjs --review --evidence "$HOME/hq-evidence/studio-review" --size 1440x900 --theme light
```

Only this mode starts the repository's disposable Planner and configures its
loopback proxy in the new profile. No account, external service, clipboard
handoff or send is needed. The runner repeats the Tideline board journey
through the saved Crossings comment and unsent request.

Before planning, **Inspect source** opens **Source preview**. The runner uses
Tab and Space to hide and show mark A, then Tab and Enter on **Back to draft**.
The same request must stay selected and **Inspect source** must regain focus.
Compare the numbered draft, preview, hidden-mark and return screenshots at
both sizes with `source-sailing-1-Crossings.png`. Check `decoded` for the
original pixel hashes and `inspection` for the fitted image, mark coordinates,
button hit targets and draft digest. The draft, attachments and receipts must
stay unchanged. Inspection must make no Planner requests.

**Plan review** then shows the request ID and **Review design request** with an
empty Planner. **Create in Work** must create one Inbox card. In Weekly plan,
**Set time** and **Schedule** put it on today's date from 09:00 to 09:30 in
Planner's default zone. At both widths, the runner measures the saved card and
its confirmation in one frame before taking the screenshot. The title, full
time range, **Target** and **Plan for…** must fit inside the viewport and
scrolling containers. The confirmation, **Undo** and earlier notifications
button must stay visible and clear of the card. Check `observations.scheduledCard`
for text bounds, clipping, hit tests and overlaps, including on failure.

Before scheduling, `observations.inboxFooter` checks the open card while the
Inbox confirmation is visible. Scroll to the footer and verify that the
confirmation is clear of the Archive button and planning note. Nine hit
points on each of these and Undo must pass without activating any action.

After the scheduled screenshot, check `observations.weeklyNotices`. The driver's
F8 key press must move focus from the card title to the schedule's **Undo**
and back. The native driver sends Enter and Escape on the disclosure. With
history open, both the Inbox capture and the schedule must have reachable
**Undo** and dismiss buttons, clear of the card. Neither action is invoked.
Opening history may scroll the days just enough to keep the card visible.
Closing history must preserve the reading position and disclosure focus.

At 760 × 560 the driver also doubles computed text sizes and numeric line
heights with history open and closed. It checks **Status or date…** and
**Filters** before scrolling. With history open, time and **Plan for…** must
stay visible on their own. After a deliberate scroll and Escape, the driver
reveals the card and checks both actions again.
Every line of each confirmation and its planning-only
message must be readable, allowing scrolling inside notifications. The driver
restores the temporary styles and scroll positions before continuing. This
checks reflow after the save and leaves OS settings and page zoom unchanged.

The runner opens the scheduled card, follows **Open Design request**, verifies
the selected row and private editor, then repeats **Plan review**. Exactly one
**Open card** must return to the same item, with no create option. Following
its link again must leave the original Design documents unchanged.

In the final `report.json`, look for `hq.studio-board-review/v1`. Compare
`draft` and `target` for project, request and revision, and `observations` for
one item at revisions 1 and 2 through shutdown. Both `observations.returns`
entries must show the original request ID in `requests/requests`. The only
Planner writes in `requests` must be one successful item POST and one dates-only
PATCH to that item. The runner checks both bodies against the saved records. Check
`authHeaders` is false, `connections` shows no Jones profiles or destinations
and live send held, and `review.count` is zero. Inspect the numbered Work
screenshots for neutral labels. The synthetic note belongs in Design and its
private evidence only. A missing control, unavailable link or uncertain save
fails the run. Inspect that evidence before another trial.

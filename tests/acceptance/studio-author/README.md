# Studio flow authoring in Electron

Run each case separately from the clean HQ task branch with Node 24.19.0,
a fresh desktop build and the [board prerequisites](../studio-board/README.md).
Use a dedicated, privately owned evidence directory outside the checkout.
The runner does not install dependencies or build the app.

```sh
node tests/acceptance/studio-author/run.mjs --evidence "$HOME/hq-evidence/studio-author" --size 760x560 --theme dark
node tests/acceptance/studio-author/run.mjs --evidence "$HOME/hq-evidence/studio-author" --size 1440x900 --theme light
```

Each invocation starts empty. The board fixture supplies the folder selection
while HQ is closed. **Add & sync** imports Harbor and Crossings. The runner
places both versions, selects the pair and clicks **Create flow**. It names
the flow, links Harbor to Crossings, moves Crossings first, sets it as the
start and links it back to Harbor. On each screen **Add link** must create
the first default rectangle `(78, 550, 234, 44)` with the next step as its
destination. The runner selects the contents of each number field and types
the illustrated button's bounds `(22, 579, 346, 59)` in source pixels. Both
[fixture images](../studio-board/fixture.mjs) use that rectangle. The return
link is named **Visit Harbor** on the **Review sailing** artwork. After
editing each rectangle and replacing the start screen, the letter must
stay inside the capture and outside the illustrated button.

Immediately after creation the runner opens **Edit flow** and moves the
first step later. With the original **Saved “Plan an island day” in Flows**
confirmation still visible, it checks the center and eight points inset
5 CSS pixels on **Save changes** and **Cancel**. It fails if either action
is disabled, covered by the notification or misses a hit test. It clicks
**Cancel**, discards the temporary reorder and checks every saved document
and revision. Back on Canvas, **Play from here** on Harbor and **Restart**
must show different screens.

A second synthetic build changes only the timetable. **Refresh screens**
uses the existing subscription. The saved flow must still show the old
timetable until **Edit flow → Replace version → Save changes**. The runner
checks the focused, enabled replacement picker and selects the new option
through its DOM input and change events. It checks the step and label,
tabs to **Version ID** and uses Enter to expand it. The focused control and
every line of the new identifier must be visible together before the driver
takes a screenshot or scrolls. A second Enter collapses the identifier. Native folder and dropdown menu interaction are
outside this check. The runner checks both footer buttons
again before saving the replacement. The confirmation may have expired by
this second check.

Both directions run on Canvas after creation, in Flows after refresh and
after replacement, and on Canvas after restarting HQ. Each pointer gesture
uses the displayed capture to map a source point into the window. The cream
gap at `(195, 564)` lies inside the old default. Clicking it must report a
miss, reveal links and leave the current screen and history intact. The
runner hides the hints and measures the image again. The dark button center
at `(195, 608.5)` lies below the default. Clicking there must follow the
expected link exactly once. The pixel samples come from the decoded PNG.
The pointer events exercise HQ's saved-screen player. Live websites are
outside the scope of this journey.

Require a zero exit, a complete `.closure.json`, and a passing
`hq.studio-author/v1` report with matching build digests and successful
cleanup. Keep the printed evidence directory private. Compare `created`
and `saved.flows[0]` in `report.json`. Only the Crossings version and
capture digest may change in the flow value. Inspect `footer.afterCreate`
and `footer.replacement` for the notification bounds and hit points. Check
`decoded` against the source PNGs and `plays` for all four phases
(`original`, `pinned`, `updated`, `reopened`). In `pinned`, `source` records
whether any active notification obscures the capture explanation. An empty
`notices` list means the confirmation already expired. Each click records `outside`,
`miss`, `afterMiss`, `inside`, the resulting `history` and milliseconds from
the center tap through destination verification. Check `steps` and
`launches` for elapsed milliseconds. After restarting the app, the two
original cards must remain pinned while playback from Harbor reaches the
revised timetable.

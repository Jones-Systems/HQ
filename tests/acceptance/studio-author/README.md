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
start and links it back to Harbor. **Play from here** on Harbor and **Restart**
must show different screens.

A second synthetic build changes only the timetable. **Refresh screens**
uses the existing subscription. The saved flow must still show the old
timetable until **Edit flow → Replace version → Save changes**. The runner
checks the focused, enabled replacement picker and selects the new option
through its DOM input and change events. Native folder and dropdown menu
interaction are outside this check. Player clicks use the actual on-screen
hotspots in both directions.

Require a zero exit, a complete `.closure.json`, and a passing
`hq.studio-author/v1` report with matching build digests and successful
cleanup. Keep the printed evidence directory private. Compare `created`
and `saved.flows[0]` in `report.json`. Only the Crossings version and
capture digest may change in the flow value. Check `decoded` against the
source PNGs, `plays` for the link history and click-to-verification times,
and `steps` and `launches` for elapsed milliseconds. After restarting the
app, the two original cards must remain pinned while playback from Harbor
reaches the revised timetable.

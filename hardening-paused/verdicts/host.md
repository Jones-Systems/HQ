# host findings: disproof (by the social agent, worktree /home/user/hq-wt/social at 44199ee)

Paused by order part-way. Only host-6 has a verdict. host-2, 3, 4, 5, 7 have none yet. host-1, 8 and 9 were taken off the list by the coordinator.

## host-6: CONFIRMED BUT the proposed fix has a cost, and there is a second place
All runs: real Electron 44.9.0, Linux, Xvfb, root, --no-sandbox, loopback server, HQ_QUALIFY_PREVIEW=1. Mac not tried. Probe: $S/social/probe/probe.mjs, started with run.sh <dist>.
- Reproduced on main: a page with a stalled image, or a stalled script in its head, gives NO ANSWER from open after 12 s (my limit; the finding saw 25 s).
- Slow but healthy pages open today: document answering after 8 s opens at 8.2 s, streamed page 8.1 s, image arriving at 6 s 6.1 s.
- Way out (read, not run): leaving Design altogether sends `deactivate` and ends it (PresentationShell.tsx:343). Moving to another Design section while a first open is pending does NOT: closePreview has no session yet, so it only raises `lifecycle` (interactive-workspace.ts, closePreview) and the host is never told; `busy` stays set. While a `navigate` is pending, "Close preview" is disabled by `busy` (InteractivePanel.tsx:413), but leaving the section closes the session.
- Second place, reproduced: a link inside an open page to a page with a stalled image. The page moves on, status then says blocked/agent-unavailable, mode is refused after 3 s and capture times out. A limit only around loadURL does not cover this. By reading, the same message would come for a healthy page that needs more than 3 s between dom-ready and load.
- Fix tried in a scratch copy of the built host, with a 3 s test limit and contents.stop() once dom-ready was seen:
  - stalled image: opens at 3.1 s and capture works.
  - cost: stop() cancels everything still in flight for good. A healthy image due at 6 s never appears; on a busy page a pending fetch failed, the EventSource closed and the image errored.
  - pages without dom-ready at the limit are refused: the stalled head script (wanted), but also the healthy 8 s stream. A slow document would be refused by the same rule; not run with the patch.
- Going on WITHOUT stop() does not work as a simple change: open was refused with `load` after 6 s, because the agent script gets no answer while the page is loading.
- So: a limit is needed, but a generous one (the finding names no number; 3 s was only for the test), and the person should be told that loading was stopped. Whether to refuse slow documents at all is a choice to make on purpose, since they open today.
- No open PR touches preview/host.ts or interactive-workspace.ts. Existing lifecycle tests were not run against a patch.

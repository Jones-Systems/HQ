# Disproof of design-library findings (by agent `planner`)

## design-library-1: CONFIRMED (HIGH)
- Path in the app: compose/closure-views -> sections/requests/View.tsx RequestsSection -> RequestsView.tsx:100 -> DraftEditor. RequestsView passes `state.draft` straight from the session, so no parent holds the typed text. New requests open with the title focused and selected (focusTitle), so typing a title is the first thing an owner does.
- Reproduced three ways: the agent's test in my worktree ('Fixtheheader'); my own test through the real RequestsView; and real Chrome with real key events on the section's own harness (`node $S/planner/chrome/drive.mjs`): typed title -> "Fixtheheader", two uncaught ValidationErrors, no message on screen.
- Worse than reported: pasting a title that ends in a space ("Pasted title ") is refused whole, and so is one with a tab inside.
- Deliberate? Trimming is the storage rule in validate.ts `line`. Nothing says typing should be refused. No open PR touches DraftEditor.tsx or validate.ts.
- Fix: right idea, with one trap. A plain local copy goes stale when the draft changes underneath it (Reconcile, DraftConflict, freeze). Deriving it avoids that: show the typed text only while typed.trim() equals draft.title, else draft.title. Trimming inside session.edit alone does not help, the field would still snap back. Inner tabs need replacing or refusing with a message.
- Checked in Chrome: `Fix<TAB>the header` pasted into Title is refused whole (`draft.title: control character`).

## design-library-2: CONFIRMED BUT (MEDIUM stands; wider trigger, and the proposed fix is not the right one)
- Real Chrome: 20,001 characters over existing text leaves the field unchanged, one uncaught ValidationError, no message. Reproduction also fails for the stated reason in my worktree.
- Wider: length is not needed. A form feed anywhere in the pasted text (`page one<FF>page two`; text copied from some documents contains one) refuses the whole paste the same way (`draft.intent: control character`).
- Fix: `maxLength` replaces a visible no-op with a silent cut. Measured in Chrome: a textarea with maxLength=20000 given 20,001 characters keeps 20,000 and says nothing. It also does nothing for the form feed. Better: keep the typed text on screen and show a FieldError saying why it is not saved, as ManualReturn.tsx:51-52 does for its statements. One mechanism then covers findings 1 and 2.
- Same fault elsewhere, milder (LOW): "Ask" with a question over 4,000 characters throws from the submit handler (DraftEditor.tsx, `ask`): nothing happens and nothing is said, but the text stays in the box. Tested. The clarification answer has the same limit and the same unguarded call; read, not tested.
- Other text fields in requests/ui keep their own local state and check on submit, so they do not have this fault.

## design-library-3: CONFIRMED BUT (MEDIUM stands at the low end; the fix as written would show a wrong state)
- Nothing above catches it. pipeline.ts wraps submit and swallows its own failed read-back ("The outbox result is durable; a failed lane read-back must not relabel it unknown. Refresh re-reads it."), but the panel's load() runs after that, outside the catch. ConnectorPanelHost calls `void controller.confirm()`.
- Reproduced through the real app pipeline, not only the bare controller (`$S/planner/runs-reload.test.ts`, copied next to pipeline.test.ts to run): one failed `get` or `list` after the send -> confirm REJECTED "storage is busy", busy true, reason "Sending…", sends 1.
- "Refresh saved results" is the intended way out and is disabled while busy. Leaving Runs does clear it (the cleanup calls controller.cancel(), which emits). Verified by reading.
- The fix must not be only "always emit". If the failed read is `get`, `record` is still the copy from before the send, so the refreshed panel says sendEnabled true and status null: it offers to send again. A second send is refused by the saved request record ("Already handed off. A send is single-use"), attempts stay at 1, so no double send, but the screen says the opposite of what happened. After a failed re-read, hold Send with a reason such as "The saved state could not be read. Refresh saved results.", as historyError already does, and return the action's own result.
- Trigger is a transient storage read error; I found no evidence of one happening in practice.

## design-library-4: CONFIRMED (MEDIUM; stronger than reported, with one wrong reason in the write-up)
- Path: use-screenshot-importer.ts:146 -> env.importScreenshot -> env.ts:79 adoptFlatLibrary, after every saved screenshot.
- Speed re-measured from my worktree (`$S/planner/adoptbench.mjs`, 1 MiB images, RAM disk): 10 saved 90 ms, 100 saved 304 ms, 300 saved 991 ms (hasBlob 832 ms, 301 MB re-read). Matches the report at 100 and 300; my 10 figure was 90 ms against 42 ms.
- I expected one document write per website to be a second cost. It is not: 20 images on one site or on 20 sites both give 21 hasBlob and 1 writeDocument.
- The write-up says refreshAvailability() exists for noticing missing files. It does, but nothing in the app calls it (only its definition, README.md:123 and graph.test.ts). So today an import IS the only thing in the app that notices a saved image has gone missing. Tested (`$S/planner/adoptfault.mjs 5 1 missing`): after deleting one image file, the next import records it as blob-missing.
- What the fix gives up: that notice, for images already recorded `present`. Cost is small. The one app reader is reference-canvas.ts:116, which shows "Image unavailable" for a pinned capture; library cards (reference-canvas.ts:101) already never use the flag. exportPacket, which leaves missing images out, has no app caller.
- What the fix also repairs, not in the report: one DAMAGED image file stops later imports reaching the reference graph. hasBlob throws on a digest mismatch in the workspace store, so adoptFlatLibrary fails each time. Tested (`adoptfault.mjs 5 1 corrupt`): two imports in a row, both saved but graphReady false, and captures stayed at 5.
- Images recorded as blob-missing must still be re-checked, so late files clear; the proposed fix does that.

## design-library-5: CONFIRMED (LOW)
- Reproduced in my worktree: 300 CJK characters in one address -> saved as created; on reopen {mode: read-only, reason: invalid-document, detail: ...source.url}.
- No app route reaches it. Screenshot form, Save link and pasted links check normalizeLinkUrl, which limits the result. Packet import checks it too (packet-files.ts:107). The example seed uses fixed addresses.
- One other caller, by reading, not tested: the reference producer passes gallery addresses to importTree and then re-reads its own packet (producer/src/assemble.ts), so one such address would fail the whole source with `packet-invalid` instead of being rejected by itself.
- Fix is right and safe: the loader refuses such an address today either way, so no library that opens now would stop opening. Callers already handle null.

## design-library-7: CONFIRMED BUT (LOW stands; the proposed fix would lose data and costs a registry change)
- Reproduced: run 1 with the image missing stores 3 images; image restored; runs 2 and 3 say `unchanged` while reporting a publishableDigest that is not the one on disk; still 3 images.
- Is `unchanged` a promise? "Re-running an unchanged source writes nothing" (README.md:31, store.ts:45; tests gallery, study, cli). A restored image is a changed source, so writing then does not break it. All three tests re-run identical input and would still pass.
- The trap: "swap when they differ" also fires the other way. Tested: full run stores 4, then the image goes missing, run 2 reports `unchanged` with blobsHeld 3 and a different publishableDigest, and the store correctly keeps 4. The proposed fix would replace that complete set with a smaller one. Only replace when the new run holds every stored image and at least one more.
- A swap also breaks "a packet set is either complete or absent" for a moment, because a rename cannot replace a non-empty directory.
- Cost: store.ts is hash-registered in tools/updater/packaging/compatibility-registry.json (`reference-producer`), so any edit fails the Foundation compatibility check until that hash is updated, and open PR 310 also edits that file.
- Smaller option: report the truth instead of `unchanged` when the stored publishable packet differs. It still edits store.ts. Given LOW severity and an easy workaround (delete the output folder), I would report this one rather than fix it now.

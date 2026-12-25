## Verdicts by `wiki` (paused after design-app-4)

### design-app-4: CONFIRMED (high impact, uncommon), with a smaller fix in a different place

Reproduced with the built desktop host, the real file store, the real bridge and the real importer. Only the picker and the pixels are synthetic. Scripts: `$S/wiki/dis/after.mjs`, `$S/wiki/dis/undo.mjs`; output of the second: `$S/wiki/dis/undo.log`, `undo-host.log`. Run on HEAD 44199ee from /home/user/hq-wt/wiki.

- 3,000 versions, 1,929,735 bytes; import of 100: 1,992,005 bytes, loads; second import of 100: "Imported 100 screens", then every project read fails with "Couldn't load the project. Design storage is unavailable right now."
- Reachable with one window: production opens the store with imports enabled (`design-host-production.ts:21`). It needs about 2,900 saved versions in one project first.
- Beyond reach afterwards:
  - Projects content, Annotations, folder sync, any further import: fail. Canvas opens but says "Project views unavailable". The Compare and Flows environments still open; I did not check what they then show. So the finding's list of failing screens is slightly too wide.
  - Undo: if the import updated existing records, Undo itself fails ("Couldn't undo the import"), because the content link loads the project first. If it only added records, Undo reports success and the project still does not load. Versions are append-only, so Undo never shrinks the document.
  - Registering the same project again returns the existing entry. I found no route that removes a project (search of the code, not a run). Export is `disabled` in this build. Restart: still fails.
  - Other projects still load.
- Other write paths (read of every route in `design-host.ts`): `doc.put`, `cache.put`, `event.append` and the receipt write check 2,000,000 bytes; `blob.put` and import blobs check 16 MiB, the same as the read. `import.commit` documents are the only write without the read's limit, and `imports-storage.ts` is its only caller.
- Can it grow between plan and commit? No. The content document is written with `expectedRevision` from the same load, and the store checks it, so a change in between is a conflict.
- Measured the same way? Yes: UTF-8 bytes of `JSON.stringify(value)` of the same value on both sides (`design-host.ts:99`, `:162`).
- Fix, tried in a scratch copy only (`$S/wiki/dis/tree`, `git diff` there):
  - Best place: `commit()` in `modules/design/app/compose/imports-storage.ts`, next to the existing `import-total` check: refuse when any `put-document` value is over 2,000,000 bytes, with the existing `too-large` failure. It covers every document of the batch and knows whether it is an apply, undo or resolve; `plan` does not. Result: "Couldn't apply the import. It is larger than HQ can store. Nothing was changed.", project still loads, a 5-image import still fits, Undo works.
  - Checks in the scratch copy: design-app's failing test passes; it, imports-env and imports-storage together 50 of 50.
  - Host check alone (`validImportOps`, one condition) also keeps the project safe, but says "HQ refused the request because some details are not valid." It is the stronger guard, not the clearer one.
  - PR 320: `design-host.ts` itself merges cleanly with that host line (`git merge-file`, 0 conflicts). But `design-host.ts` is hash-registered in `tools/updater/packaging/compatibility-registry.json` (`design-store-compare`), and PR 320 changes that same hash line. PR 320 already conflicts with main there. `imports-storage.ts` is not registered.
  - `modules/design/app/compose/BACKEND-CONTRACT.md:531` describes the commit cap and would need the new reason.
- A project already in this state (for the owner, not a planned fix): the data is intact. A scratch copy of the host that reads up to 8,000,000 bytes opened it: 3,200 versions, 2,057,275 bytes. Saving still failed (`invalid`) because the write limit was unchanged, so reading more gives a read-only project; editing needs a higher write limit or a split record.

### Others: no verdict yet
See `$S/pause/wiki.md`.

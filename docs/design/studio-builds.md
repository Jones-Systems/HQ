# Studio build folders

Studio reads local screenshots from folders selected in desktop main. Its
reader does no writes, launches, network requests, background scans or image
caching. A project can publish a build separately after capturing its screens.
The chooser, selection storage, renderer port and projection into HQ versions
belong to the host. The [Node entry point](../../apps/desktop/electron/studio-builds/index.ts)
exports the complete TypeScript interface and limits.

## Publish from an app's build script

Use Node 24.19.0 and a local HQ source checkout on macOS or Linux. The
[producer](../../tools/studio-builds/produce.mjs) uses the reader's source
validators directly. Keep the checkout together. No install, Electron build,
running HQ app, network access or Git command is needed.

1. Have your existing capture step finish writing a dedicated directory of
   PNGs you own. Keep names like `Home.png` identical across builds, including
   case. Put the run number in the build ID so HQ can match views by filename.
2. Set `HQ_ROOT` to the HQ checkout. In your app's project directory, run this
   after a successful capture. Supply the run number and actual source revision
   from the build job. Stop the job if the producer exits nonzero.

~~~sh
node "$HQ_ROOT/tools/studio-builds/produce.mjs" \
  --project . --input ./out/review \
  --build-id "ci-${RUN_NUMBER:?}" --revision "${SOURCE_REVISION:?}"
~~~

3. For run 42, the result is `.hq/builds/ci-42/` inside the designated project.
   In Design → Projects, choose **Add screen folder** and select the project
   directory, its parent or just the project's `.hq/builds` directory.
   Choose an existing project or name a new one, then select **Add & sync**.
   A folder can contain several projects. Only collections you connect
   are added to saved projects.

The desktop retains up to eight selected folders. While the saved Design
workspace is open and visible, it checks them every five minutes and on
entry, focus and return to visibility. Automatic checks are at least thirty
seconds apart and skip a busy library. **Refresh screens** checks immediately.
The sample workspace does not refresh your folders.

Open **Screen folders** to see which collections are connected and retry
unavailable sources. **Stop syncing** leaves the folder available for other
collections. **Forget folder** removes that selection and its connections.
Both actions preserve saved versions, annotations and canvas placements.

Only immediate, visible PNGs and an optional `manifest.json` in the input
directory are read. Use the [manifest format below](#build-metadata) for a
build title and per-screen title, route, viewport or order. The producer
requires `--revision` or a manifest `sourceRevision` so feedback can refer to
the captured revision. If both are supplied, they must agree. Metadata can
describe a subset of the PNGs. The output lists every PNG once in reader
order with consecutive order numbers from zero. Extra fields are discarded.
The original PNG bytes, including any embedded metadata, are copied unchanged.

Paths can be absolute or relative to the caller. Use existing link-free
directories without `..` components. The build ID must be a single visible
folder name. Use a fresh ID for each run. The producer refuses existing
destinations, unsafe links, PNGs that fail the reader's structural checks and
invalid metadata. The CLI prints a JSON receipt such as
`{"buildId":"ci-42","sourceRevision":"9b9c032","screens":2}` on success and
a diagnostic to standard error on failure. The Node API returns the same
receipt or rejects.

Keep the input and project directories stable during publication. Files
are created exclusively in a hidden sibling directory and the completed
directory is renamed into place. If two producers choose the same ID, only
one can publish. An interrupted job can leave a hidden `.pending-*` directory
which Studio ignores. The [reader limits](#identity-and-read-guarantees) apply
to each new build, including room for its manifest (at most 255 PNGs). The
producer never scans previous build contents or prunes history. Other builds
and selected folders can still exhaust the combined refresh budget.

### Try two synthetic builds

From the HQ checkout, this example calls the same API as the CLI. It creates
a temporary demo, prints the project to select and leaves both builds for
inspection. The two views use one-pixel PNGs. Replace the example input with
your finished capture directory in a Node build script.

~~~sh
node --input-type=module <<'JS'
import { mkdir, mkdtemp, realpath, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { produceBuild } from './tools/studio-builds/produce.mjs';

const demo = await mkdtemp(join(await realpath(tmpdir()), 'studio-demo-'));
const project = join(demo, 'Sample');
const input = join(demo, 'captures');
await mkdir(project);
await mkdir(input);
const pixel = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/iZk9HQAAAABJRU5ErkJggg==', 'base64');
for (const name of ['Home.png', 'Cart.png']) {
  await writeFile(join(input, name), pixel, { flag: 'wx' });
}
await writeFile(join(input, 'manifest.json'), JSON.stringify({
  screens: [{ file: 'Home.png', title: 'Welcome', route: '/start' }]
}), { flag: 'wx' });
for (const n of [2, 10]) {
  console.log(await produceBuild({ project, input, buildId: 'demo-' + n, sourceRevision: 'sample-' + n }));
}
console.log(project);
JS
~~~

For an isolated check with automatic fixture cleanup, run the
[producer and reader tests](../../tests/acceptance/studio-builds.test.mjs)
from the HQ checkout.

~~~sh
node --test --test-concurrency=1 tests/acceptance/studio-builds.test.mjs
~~~

## Main-process use

1. Give each selection a stable, unique opaque ID, a display label and the
   absolute, link-free path from the native chooser. Construct one
   `new StudioBuildLibrary(roots)` for the active selection. A UUID works as
   the ID. Keep paths in main and mint a fresh ID when changing a selection.
2. Await `list()` on refresh. The serializable `StudioBuildList` contains
   `complete`, per-root `roots` status and `projects[].builds[].screens[]`.
   Pass only this projection through a narrow port. Display titles and routes
   as plain text. Never pass a path, a selector or a URL from the renderer.
3. Await `read(screen.id, screen.digest)` on the same instance. It returns
   fresh `Uint8Array` PNG bytes. Translate a rejection into a generic
   unavailable result and offer a refresh. Keep exception stacks in main.
4. Replace the instance when selections change. Discard outstanding results
   from old instances. The first successful root lookup pins its directory
   identity for this instance. Main owns any identity checks across restarts.

Calls run in order. Each refresh replaces the in-memory read index, even on
failure. A root can be `ready`, `empty`, `partial`, `missing` or `unavailable`.
Only ready and empty roots are complete. A partial scan retains valid siblings
and reports deduplicated issue codes. An incomplete result cannot establish
deletion. Preserve existing workspace versions and links independently.

## Folder layout

The selected directory may itself contain PNGs or be a project. Studio also
checks immediate non-hidden child projects. It never walks an arbitrary
subtree. These examples show the supported locations relative to a selection.

~~~text
01 Start.png
02 Details.png
manifest.json
Project A/.hq/screens/Home.png
Project A/.hq/builds/2/Home.png
Project A/.hq/builds/2/manifest.json
Project A/.hq/builds/10/Home.png
Project B/data/collection.json
Project B/images/phone/Home.png
~~~

Direct PNGs form a `folder` build, `.hq/screens` a `screens` build and each
named folder under `.hq/builds` a `build`. The project title defaults to
the root label or child directory name. PNG extensions are case insensitive.
Hidden files and hidden build folders are ignored.

Selecting `.hq/builds` directly reads only its immediate visible release
folders as one project with the selection label. Studio never opens the
parent project or sibling `.hq/screens` through that selection. Selecting
one release directory directly keeps its existing `folder` identity and
checks only that release. A plain directory named `builds` elsewhere has
the ordinary folder behavior.

### Which releases appear on refresh

Roots retain selection order. Project folders, build IDs and PNG filenames
use the [reader's natural order](../../apps/desktop/electron/studio-builds/files.ts)
with English numeric collation, base sensitivity and an exact UTF-16 spelling
tie-break. For example, `ci-02` precedes `ci-2`, then `ci-10`. The greatest
build ID is newest. Use one prefix and increasing run numbers. Manifest
titles, source revisions and filesystem timestamps do not determine recency.

Within each root, Studio tries one release per project per round, newest
first, before loose PNGs, `.hq/screens` and gallery states. A release must
fit with its manifest, if present. A failed read still spends its budget.
When history exceeds the limits, the root reports `partial` with `limit`.
With nine releases of 31 PNGs and one manifest each, the 256 candidates
cover releases 2 through 9. The next refresh starts at the newest ID again.

The result keeps direct PNGs and `.hq/screens` first, then the accepted
releases **oldest to newest**, then gallery states. Preserve this order
when flattening `project.builds` for immutable append. The
[host](../../apps/desktop/electron/screen-folders.ts) preserves that order
and maps `screen.viewId` to `screen.key`. At
[`syncScreens`](../../modules/design/app/compose/screen-versions.ts), match
the saved version for each view before filtering out duplicates. If an unseen
screen precedes that saved head, appending it as the latest would promote
older history. List position orders just this refresh. If the saved head is
absent, the list alone cannot establish its relation to an arriving release.

For releases, HQ keeps the build ID and screen handle with the immutable
version ID in a project, folder and collection scoped record. Before advancing
a missing head, the renderer checks the saved handle against the pinned
version. The desktop checks the same project and filename and compares the
two build IDs using the scanner's natural order. No path is reopened. A
later verified build can advance the view after the source removes the old
release. An unverified order leaves the saved version in place. Reconnect
the original release to recover ordering for an older workspace.

The order record is revision checked and saved before the content update.
After an interrupted write only entries matching saved heads can be used.
The next change can discard obsolete entries after the content revision
advances. Walkthroughs and comments continue to point to their original
versions.

### Build metadata

An optional UTF-8 `manifest.json` beside the PNGs can supply a build title and
ordered screen descriptions. The optional `sourceRevision` names the source
revision for changes against this build. Use up to 128 ASCII letters, digits,
periods, underscores or hyphens, starting with a letter or digit. Omit it
when the revision is unknown. HQ never infers a commit from a directory name.
The schema field may be omitted.

~~~json
{
  "schema": "hq.studio-build/v1",
  "title": "Release candidate",
  "sourceRevision": "9b9c032",
  "screens": [
    {
      "file": "Home.png",
      "title": "Home",
      "route": "/welcome",
      "viewport": { "w": 390, "h": 844, "dpr": 3 },
      "order": 0
    }
  ]
}
~~~

Each entry must match one enumerated filename exactly, once. A nonnegative
integer `order` defaults to the array index. Ties and unlisted images use
natural order, with unlisted images last. For a named release, every visible
PNG and any present manifest must pass validation. An empty release, missing
declared file, unsafe PNG, invalid metadata or failed read marks the root
partial and withholds the entire release, including its image read handles.
Other complete releases remain usable. Loose PNG folders and `.hq/screens`
retain valid images with default metadata on a manifest error and report a
partial root.
Defaults are the filename stem, route `/` and the image's pixel size at DPR 1.
Viewport sizes are positive integers, DPR defaults to 1 and must be positive
and at most 16. Pixel dimensions `w` and `h` always come from the PNG.
Labels are limited to 160 characters and exclude path separators, percent
escapes and control characters. Routes accept simple slash-prefixed application
segments and reject queries, schemes, traversal and common filesystem locations.

### Local gallery stills

Select a collection directory or its immediate parent. Studio recognizes the
[gallery adapter's](../../modules/design/discovery/src/adapters/gallery-index.ts)
`data/collection.json` shape. Each `variations[]` item with an `app` or
`screens` presentation becomes a `gallery` build for its image states in
declaration order. Each `presentation.screens[].states[]` needs a local PNG
`src` under `images/`, `screens/` or `screenshots/`, relative to the collection
directory. Only absent or `image` sources qualify. Variation, screen and state
IDs use 1–128 ASCII letters, digits, underscores or hyphens. A supplied state
`digest` must match. State title, route and viewport default to screen metadata.
References have at most five components and 512 characters.

These are local stills with locally computed hashes. This reader never follows
viewer links or web prototypes and never asserts verified registry provenance.
Use the existing verified source adapter for registry exports and their
manifest, index, inventory integrity and launch policy.

## Identity and read guarantees

Project, build, screen and view IDs are namespaced hashes. The root ID and
project-relative identity scope them. Titles, sort position and PNG bytes
never enter identity. The same filename in different builds of one project
shares a `viewId`. Gallery views use the screen and state IDs. Each build has
its own screen ID. Treat a content change as a new immutable HQ version,
retaining the exact `sha256:<lowercase hex>` digest and capture metadata.
The service never overwrites an HQ version or infers workspace links by name.

The reader rejects links, non-regular files, path escapes and detected
replacements. It checks directory identities, canonical paths, file identity,
size and timestamps around a no-follow, nonblocking descriptor read and
recomputes SHA-256 on demand. This is per-file observation. A directory scan
does not provide an atomic snapshot of an actively changing build.

| Bound | Limit |
| --- | --- |
| Selected roots | 32 |
| Entries enumerated | 1,024 per directory, 4,096 per refresh |
| Candidate files including metadata and missing image references | 256 per refresh |
| PNG / metadata / total read budget | 16 MiB / 256 KiB / 256 MiB per refresh |
| Image and viewport dimensions | 16,384 per edge and 33,554,432 pixels |
| PNG chunks and descriptor read iterations | 4,096 each per file |

The static PNG check covers the signature, header, dimensions, chunk framing,
CRCs, image data presence and terminal chunk. Main never inflates pixel data
or strips embedded metadata. A decoder can still reject a structurally intact
image. Keep decode failures recoverable and treat original image bytes as
selected content.

The [synthetic tests](../../apps/desktop/electron/studio-builds/index.test.ts)
exercise the Node service through root Vitest discovery. Native selection,
IPC validation, persistent storage and rendering require host integration checks.

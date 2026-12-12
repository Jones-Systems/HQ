# Studio build folders

Studio reads local screenshots from folders selected in desktop main. It does
no writes, launches, network requests, background scans or image caching.
The chooser, selection storage, renderer port and projection into HQ versions
belong to the host. The [Node entry point](../../apps/desktop/electron/studio-builds/index.ts)
exports the complete TypeScript interface and limits.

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

Roots retain selection order. Project folders, build folders and PNG filenames
use natural order, so 2 precedes 10. Direct PNGs form a `folder` build,
`.hq/screens` a `screens` build and each named folder under `.hq/builds` a
`build`. The project title defaults to the root label or child directory name.
File extensions are case insensitive. Hidden files are ignored.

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
natural order, with unlisted images last. Invalid metadata or a missing named
file marks the root partial and the entire folder uses its default metadata.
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

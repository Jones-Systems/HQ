# How HQ reads published galleries

HQ reads the galleries you enroll straight from the website that publishes them. There is no separate publisher or
sync service. A gallery is one kind of [source](design.md#laptop-source-catalog-contract), next to the local projects
folder and Jones projects.

## What HQ reads

- `registry-export-manifest.json` at the gallery's directory URL.
- When that file is new: `data/gallery-index.json` and each `projects/<id>/data/collection.json` it lists. HQ saves
  the resulting list of projects, never the sites themselves.
- A project's own page, only when you open its live preview.

## How often

| Source | When HQ reads it |
| --- | --- |
| Gallery | A check about 5 seconds after start, then every minute while HQ is on screen, and at once when you come back to HQ or the network returns. Checks are at least 30 seconds apart. |
| Local projects folder | Design's own scan every 5 minutes. A finished scan also updates the Settings source, whose own 15-minute read is now only a fallback. |
| Jones projects | Every 15 minutes. |

A check sends the manifest's `ETag` or `Last-Modified` back to the server. If nothing changed, the server answers with
an empty `304` and HQ reads nothing else and writes nothing to disk. HQ reads the full list once after each start, and
again only when the manifest changes. A server that sends neither header is read in full every 15 minutes instead.

Gallery checks stop while HQ is hidden or closed. Nothing is installed to run outside HQ.

**Cost at rest:** one request and about 1.5 ms of CPU per gallery for each minute HQ is on screen, and none while it is
hidden. Measured on 2026-12-25 over 200 checks of a gallery with 87 projects. A full read of that gallery took 11
requests, 1.2 MB and 95 to 160 ms of CPU.

## What HQ shows

| Situation | Settings and source details | Projects in Design |
| --- | --- | --- |
| Up to date | "Published" and "Last checked" dates, shown apart, so an old gallery never looks new | Listed as fresh |
| The server sends no date | "Publish date unknown." | Listed as fresh |
| Unreachable, or this computer is offline | Marked stale, with the date of the last successful check | The last saved list, marked offline |
| Never read successfully | Unavailable | Nothing to list |
| A project left the gallery | | Removed after a complete read. A partial read keeps it, without a live preview |

HQ tries an unreachable gallery again after 2, 3, 5 and then every 9 minutes, and at once when you come back to HQ.
Saved lists open without the network. Live previews need the gallery's server, because HQ keeps no offline copy of
the sites.

## Decisions

- **Read the published site instead of running a publisher.** The site is already the finished output, and asking
  whether it changed costs almost nothing. The earlier publisher rescanned folders all day to answer the same question.
- **Check often, read rarely.** New work should appear by itself and feel immediate, without steady CPU use.
- **The earlier publisher is paused, not deleted.** HQ's reader for it was removed in one commit. Reverting that commit
  brings the reader back if the publisher returns.

## Code

- [`sources/host.ts`](../../apps/desktop/electron/sources/host.ts): `check`, `refresh` and the shared folder scan
- [`source-auto-refresh.ts`](../../apps/desktop/src/source-auto-refresh.ts): timing, back-off and `SOURCE_CHECK`
- [`modules.tsx`](../../apps/desktop/src/modules.tsx): starts both loops and wakes the gallery check

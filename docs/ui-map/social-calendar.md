# Social calendar and representative empty state

## Calendar to Library

The [desktop service wrapper](../../apps/desktop/src/services/domains.tsx)
chooses the Social port. Calendar reads the loaded workspace features. Timed
editing depends on `hq-editorial-timebox-v1`. An example can supply that
feature. Its presence in source establishes nothing about a live service.

The [calendar](surfaces-social.md#social-calendar) has **Agenda** and a button
that cycles Month, Week and Day. V returns from Agenda to the saved grid.
A, M, W and D select views directly. Month and Agenda page by month. Week
and Day page from the chosen day. Social defaults to Sunday here. Its optional
`weekStart` prop can request Monday, but the desktop wrapper supplies no
override. The grid displays the computer zone. A saved slot retains its own zone.

In the compact toolbar, check the brand, count for the range, **No posting**,
save or Undo state and sync status. **New draft** opens Library. **Calendar
options** groups Open Library, Manage brands when available, and Calendar
shortcuts. In Month, look for boundary and single timed draft hints as space
allows. In empty Agenda, **Choose a date** returns to Month and targets a day
for keyboard navigation. Collapse the undated tray and restore it with **Show
undated drafts**. Check brand filtering and offline guidance before dragging.

| Start here | Result | What can change |
| --- | --- | --- |
| Month + or Shift+Enter on a day number | [Plan a draft](surfaces-overlays.md#social-plan-a-draft) with a day | Choose an undated draft and confirm Plan draft, or open Library |
| Week or Day with time support and moves available | Drag empty time, double-click, or focus a column and use ↑/↓ then Enter | A proposal carries time and duration. Overlap warns. No write until an explicit move or draft save |
| Start new draft or Open unsaved draft | [Library composer](surfaces-social.md#social-draft-composer) | A new editor takes the slot. An existing one keeps its text and date. Clear time leaves the day. Clear date removes both |
| Eligible chip or timed event | [Date dialog](surfaces-overlays.md#social-calendar-draft-dialog) or direct drag | Date-only planning remains available without time support. Move, resize, all-day conversion and clearing a date use a versioned draft save |

The [shared time grid](surfaces-shell.md#shared-time-grid) previews conflicts,
snaps to 15 minutes and checks for a stale event on release. Social checks
stored versions and refuses to overwrite unsaved Library edits. Successful
moves offer Undo from the toast, toolbar or Ctrl/⌘+Z. The most recent
eligible change stays available in this session when you switch domains.
Returning to the original project and brand also restores failures for review.
Dismiss failed calendar change clears that notice. An unknown result gets
one read. If it remains unresolved, [Review stored dates](surfaces-overlays.md#social-review-stored-dates)
shows the stored versions. Resume moves lifts the pause without sending a
save. These entries are unverified. None posts a draft.

## Earlier synthetic evidence

Use the [Work evidence build recipe](work.md) at port 4184 with `/?social` for a
fictional calendar, `/?social&empty` for empty Library, and `&theme=dark` for dark.
This mounts the real SocialContent with an in-memory fixture and no live service.
Reload resets fixture state. It does not qualify personal workspaces or sends.

The 2026-10-21 correction checked an earlier Agenda toggle and cycle button,
including the 8px gap, pressed state, keyboard cycling and return to Day. This
historical evidence cannot establish the current layout or behavior.
The earlier Library empty-state check used the shared StateView at 760px.
Its observation was limited to grouping and horizontal overflow in that fixture.
Native, live-save and assistive-technology journeys remain unverified.

## Recovery source discovery (2026-11-12)

Runtime status: **unverified** for the recovered candidate. Earlier synthetic
observations above are historical and do not qualify these changed views.

The retained flow assessment and all four builder handoffs are linked from
[the Social lane handoff](../handoffs/hq-life-20261103/f3-social.md).
Known entries now include Overview, Sources import desk (`sources[/<id>]`),
workbench catalog/tool (`workbenches[/<tool>]`), Library/new composer
(`library/new`, including Start draft from a result), Calendar
(`calendar[/<YYYY-MM>]`) and Runs/receipt (`runs[/<id>]`). Sidebar navigation,
remembered destinations and reference navigation are separate unverified entries.

The source preserves the page frame and sync pill, session-only source imports,
inline validation, composer conflict/unknown-save states, calendar drag and
keyboard move, and unknown run matches that read without resubmitting. The
receipt has one Copy run ID control. Shared consumers are the Social PageHeader,
InlineNotice, StateView, Dialog, SaveIndicator, TimeGrid and shell toast viewport;
other domains consuming the shared kit have not been checked by this capsule.

The accepted layout remains the retained Social flow assessment: frame-owned
gutters, workbench rail becoming a strip, Library list/composer taking turns
below 780px, compact month chips and a narrow receipt peek. No redesign or new
capture baseline was produced. Light/dark/system, reduced motion, overflow,
keyboard, accessibility, native and actual export/gallery evidence all await
serial verification. The current [Social frame](surfaces-social.md#social-domain-frame)
distinguishes example and service states. Posting remains unavailable.

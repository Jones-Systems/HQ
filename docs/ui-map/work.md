# Work presentation

Shared recovery correction (source only): the board drag ghost now uses the
UI kit's body-mounted `Portal`; its package boundary remains unchanged. Exiting
shared toasts retain their visual animation but hide from accessibility, disable
actions and reject stale action handlers. F8 targets the newest active toast.
Focused regression source covers portal ownership/cleanup and stale Undo/exit
focus. Current-head execution, native drag, focus and visual evidence are unverified.

## Enter Work

The [shell](navigation.md) owns page selection on desktop. The standalone Work
column and width control are hidden there. The rail shows Inbox and Review
counts. Work keeps unsent capture, page, filters and scroll in session.
`item/<id>` opens over the last page, with a detail sheet below 720 px of
work area. **Filters** starts closed and shows the count of active filters.
Opening it focuses search.
Escape in the group or Enter in search folds it and restores toggle focus.
N opens Capture. Keys 1–7 select views. Both yield to typing, dialogs and
local shortcuts.

The board owns horizontal scrolling. Open detail from a title or Enter, move
by menu, drag or Alt+arrows and mark Done. Alt+Left at Inbox consumes the chord
without a write or reference return. List and Glance use the same item and
move paths. Review handles triage keys before global shortcuts. Review and
Archive retain exiting rows. Timeline changes horizon and refuses a same-lane
move.

## Plan a week

1. Open [Weekly plan](surfaces-work.md#work-weekly-plan) at `board/week`.
   The `board/plan/weekly` alias renders it too and highlights Weekly plan
   in the rail. Other list IDs offer a route back to the week and have no
   editor or dedicated current row.
2. Find a matching open item. Backlog includes items with dates outside this
   week. Inbox captures offer **Sort in Review**. A card represents one date,
   so the same item can occupy several days. Days follow Planner week start.
   The separate week-only row uses an ISO week.
3. Use **Plan for…** (P), drag or Alt+arrows. The week-only row clears time
   and zone. Backlog removes the represented date. **Set time** opens the
   [schedule editor](surfaces-overlays.md#work-calendar-drop-and-schedule-dialogs).
   Check date kind, deadline and overlap labels, guarded saves and Undo.
   In desktop Weekly plan, the saved change and earlier notifications share
   the reserved row above the week. Check that the title, time, date kind and
   **Plan for…** stay reachable while Undo is visible. The days pane reveals
   the saved card when the row grows unless you have already moved away.
   Open earlier notices and scroll through them within the row. Test large
   labels, F8, Undo and Escape. Priority messages still use the full stack.
4. Up and Down move among cards. S opens scheduling. Shift+Enter on a day
   seeds toolbar capture. Hold for 320 ms to drag by touch. Check the drop
   preview, then cancel with Escape or by switching away from the window.
5. **View hours** (W) carries the week to Calendar. Double-click a day heading
   or press Enter or Space for Day. The day heading stacks above its cards
   at 30 em of available day area. Backlog moves above the week at 560 px
   of week area.

## Schedule and capture

[Calendar](surfaces-work.md#work-calendar) pairs Agenda with a cycling grid
button. A month route sets the starting month. **Calendar date options**
groups date kinds and finished items. An Unscheduled drop proposes
a kind, while a direct kind in Schedule adds a date. The editor accepts an
optional time and duration, including a **No end time** preset. Overlap warns. Invalid or unchanged edits cannot
save. An existing timed block can move, resize at either end, become all-day
or lose its date. These paths share guarded planning updates.

A toolbar title can pick up a day or week from **+** or a range from empty
grid time. **Status or date…** carries the draft into Capture. No item exists
from selecting a slot alone. Board add has its own status seed. An eligible
offline capture may be kept explicitly as an HQ draft. Escape dismisses
inline help. When moving from the field to a card, check that its target
stays in place through pointer release.

[Sync status](surfaces-work.md#work-sync-status-and-example-marker) distinguishes
a durable queue from waiting for Planner. For an unconfirmed change, the
notice says whether HQ keeps a copy on this device or only in this session.
A failed device save prompts you to copy your edits before closing HQ.
Choose **Check** in the top bar to read the result without repeating the change.
Only a proved unapplied request can offer Apply. A held queue stops checks and
sends. Stop tracking cannot establish whether an edit landed. Each live Undo
entry is consumed once, including when a shortcut and toast share it.

## Plan a Design review

1. Start at a [named, saved Design request](surfaces-design.md#design-to-work-review).
   **Plan review** checks the active project, sources and revision. The link
   carries identifiers and an opaque revision. Text and attachments stay in
   Design. Back returns to the request.
2. In [Capture](surfaces-work.md#work-capture-and-hq-drafts), check the suggested title
   **Review design request**. HQ checks an online Planner with link support
   for a card linked by project and request IDs. Use **Open card** on a match. A pending result,
   example data or changed revision can prevent creation.
3. **Create in Work** checks both sides again. Enter, Save and add another
   and offline drafts are unavailable for this action. Check Work if the
   saved link cannot be confirmed before trying to create another card.
4. Open the Design reference from the card. The request takes focus, with a
   return to the item. A missing target leaves a warning. Check for the
   intended request before continuing. Following the link starts no work.

## Qualification limits

Shared consumers: `@hq/ui` Dialog (capture and narrow detail), Menu (detail and
capture chip pickers), toast viewport (shell or standalone fallback), list motion
and navigation transitions. No shared primitive is edited. All entry points,
responsive states, focus/keyboard behavior, enlarged text, native persistence,
layout fidelity and gallery/export evidence for this candidate are unverified.
Later serial qualification must exercise wide/narrow light/dark/system states,
reduced motion, capture recovery, unknown Check without duplicate intent, one
Undo per action, board drag/cancel/edge chords and detail focus restoration.

Product entry: Work domain → Home/status board or Calendar. WorkDomain owns the
outer content gutter and scroll region; StatusBoard owns the horizontal columns
scroller; CalendarView owns the view controls. Existing Work stores, navigation,
DnD and remembered scroll offsets retain their own contracts.

## Historical fixture and observations

The earlier synthetic evidence page used these commands from the repository root.

```sh
node_modules/.bin/vite build --config modules/work/views/evidence/vite.config.ts
node_modules/.bin/vite preview --config modules/work/views/evidence/vite.config.ts
```

Port 4184 uses a static build under the app CSP, with in-memory fictional stores
and no network. `/?domain` opens the full domain; `/?domain&empty` opens the empty
board; `/?view=calendar` opens the planning view. Add `&theme=dark` for dark.
`/?states` retains the existing state matrix. Reload resets fixture mutations;
use an isolated context for remembered UI preferences. Stop only the owned server.

Verified for the 2026-10-21 correction: 12px top/side/bottom content gutters at
760/1280/1440px; toolbar visible and hidden; natural lane heights with the blank
25/50/90% board positions hitting the same full-height scroller; actual horizontal
wheel movement and keyboard horizontal navigation. At 200% text the checked
Work scroll endpoint remains reachable with its bottom gutter. Empty-board
glyph, title, description and action share the heading's inline edge. Calendar
Month→Week→Day, Enter/Space and Agenda roundtrip keep the chosen date/grid and
make no planning writes; existing tests cover persisted mode and drill-down.

Physical touchpad/shift-wheel hardware, all drag/drop combinations, full native
Electron and real-store journeys are unverified. Existing unrelated compact
controls may still need a broader text-enlargement pass; this correction only
adjusts the changed calendar controls and Interactive actions. Private logs and
capture manifests bind the observations to the candidate; see the Work Note.

The same-source enlarged-calendar follow-up adds an explicit separation probe:
at 760/1280px, both normal and 200% text, all Agenda element and text-range
rectangles remain outside the Unscheduled tray. Main/tray separation is 10px;
long titles, dates and times wrap inside the constrained left grid. The earlier
zero-document-overflow observation alone missed this overlap and must not be
used as proof of column separation. Fresh normal/enlarged captures and exact
source/build correspondence supersede the earlier calendar stress capture.

# D3 build delta after round 2

Artifact Type: work-note
Artifact ID: note.hq-overhaul-r2-d3-build-delta
Purpose: The changes to `r1-d3-build-spec.md` that round 2 (Drafting Table r2) justifies. Everything else in the spec stands.
Governing artifact: note.hq-design-overhaul-20261201
Owner: lane OV-F3b (flow review)
Authority effect: none

Tags:
- **NOW**: cheap enough before 13:30 UTC, inside `modules/design/**`, with no storage edits, no `bridged-*` edits and no schema change.
- **LATER**: everything else.

Finding numbers refer to [the round 2 critique](r2-d3-board-flows.md).

## 1. §18 Forced colours: never use `Mark` for a line — NOW (R4, R5)

Replace the `Mark` lines in §18 with these:

- **Broken stubs:**
  - a 2.5px `CanvasText` stroke, dashed `6 3`;
  - ends in a 6px ✕ cap (two 1.5px `CanvasText` strokes) at the stub's far end, so it differs from Exit (`4 3`, no cap) by shape as well as by word;
  - the "No screen" pill: `forced-color-adjust: none`, `Mark` fill, `MarkText` text and icon, and a 1px solid `CanvasText` border.
- **Guides:** 1px `CanvasText`, dashed `3 2`.
- **Gap badges:** `Mark` fill, `MarkText` text and a 1px solid `CanvasText` border.
- **Drag readout:** all its text is `CanvasText` on `Canvas`. The alignment target is underlined, not recoloured. Never set `color: Canvas` on text that has no `CanvasText` background.
- **Rule:** `Mark` is used only as a fill under `MarkText`, always with a `CanvasText` border. It is never used for a stroke, a border or a line.
- **Test:** the stylesheet check rejects `Mark` in any `stroke`, `border` or `outline` declaration inside `@media (forced-colors: active)`.

## 2. §9.4 Player hotspots and §10.5 difference regions: chips off the capture — NOW (R2)

- On the capture, draw only the 1px outline: accent for a hotspot, the region colour for a region. Draw it 2px when hovered, focused or listed as selected.
- **The letter or number chip goes in a gutter outside the capture well:**
  - a 16 × 16 chip with 11/16 semibold text;
  - in a 24px gutter to the left of the well, with the chip's top aligned to the rect's top (clamped inside the well's height);
  - when two chips would overlap in the gutter, the later one moves down by 18px;
  - the stage reserves the gutter, which reduces the fitted scale (the "shown at N%" chip reports the new value).
- No leader line crosses the capture. Hovering a chip or a list row highlights its outline, and the reverse.
- This replaces "a letter chip at the rect's top-left corner, outside the rect when there is room".

## 3. §6.4 Flow chip counts, and sample artboard names — NOW (R3)

- After any flow save made from the board (connect, retarget, Undo, Redo), the flow chips and the focus banner recompute "n of m placed" before the toast shows.
- **Test:** connecting into a screen that is not in the flow changes "5 of 5" to "6 of 6".
- **Sample workspace (§14):** an artboard title never equals a flow name. Rename the sample's Checkout artboard to "Purchase screens". Its count says "6 screens" and is not a flow count.

## 4. §7.5 Keyboard connect order and announcement — NOW (R8)

- **Order:** valid targets in ascending centre-to-centre distance from the source in board units, with ties broken by reading order (top to bottom, then left to right). The source itself is excluded.
- **Count:** every valid target on the board, including those outside the viewport. The ring brings an off-screen target into view once.
- **Announcement:** "Target {i} of {n}: {title}, version {v}. {membership}." Membership is "In Checkout, step 3" or "Not in Checkout or Gift a tin". When a link from the source to this target already exists in a flow that holds the source, add "Already linked in Checkout."

## 5. §7.4 Pick on board — NOW (R7)

- The source screen of the hotspot being retargeted gets no halo and cannot be picked. Its tooltip says "A link can't go to its own screen. Use Back instead."
- Hold the toast "Apply promo now goes to Promo applied" until after the pick. While picking, only the banner shows.

## 6. §10.7 and §2.4 Re-pin states the consequence first — NOW (R6, D7)

- When the card's current version is pinned by one or more flows, the inspector's Version block shows this line above **Re-pin to v3**: "Checkout and Gift a tin use v2. Their links won't draw on this card after you re-pin. Nothing in the flows changes."
- The toast after a re-pin reads "Payment re-pinned to v3. Checkout still uses v2, so its links show as 'not on board'.", with Undo.
- Compare's "Re-pin canvas card to v3" shows the same line.
- **LATER (D7b):** an "Also use v3 in Checkout" action that rewrites `screen.versionId`, `captureDigest`, `route`, `state` and `viewport` from the capture record. It needs a new `replaceScreenVersion` editor function and a §8 flow entry.

## 7. §15 Label placement: slot 4 and hidden labels — NOW (R10, D9)

Add a fourth thread-label slot, tried after the existing three:
- the midpoint of the longest segment, offset 24px perpendicular to it, on the side with fewer obstacles;
- it places only when no other thread's segment passes within 32px of the label box;
- it draws a 1px `--hqd-thread` leader from the label edge to the segment midpoint.

A hidden thread label leaves **no mark** on the thread: no tick, no dot and no danger hue. It shows on thread hover, focus or selection, as before. The red circles in `dense-*` are diagnostics in the mock only.

Add toasts and the collapsed inspector chip to the floating-chrome obstacles (R12).

**Test:** in the pure-function suite, two lanes on one pair at 100% place both labels, one in slot 4 with a leader.

## 8. §9.4 and §7.3 Whole-screen links in the player — NOW (R11)

- A hotspot whose rect equals the full viewport `{0, 0, w, h}` draws no outline and no chip on the capture.
- It is listed in the inspector as "A · Whole screen → Rate your order · push 240", with the tag "needs an area" and a **Draw area** action that returns to the board (§7.3).
- The step chip appends " · 1 link without an area".

## 9. §9.4 Live preview in the sample — NOW (R9)

In the sample workspace, **Open that preview** is not offered. The reason line reads: "Needs an open live preview of storefront @ 4f2a91c. The sample workspace has no live source."

## 10. §6.2 Thread colour start value — NOW

`--hqd-thread` starts at `color-mix(in srgb, var(--hq-text) 62%, transparent)` instead of 55%. Keep the existing rule: the Design-local contrast test must measure ≥ 3:1 on the board colour in the light palette and in each of the four dark palettes. Raise the mix if any palette fails.

## 11. Wording — NOW (R13)

The annotation count on a card reads "2 annotations", never "notes".

## 12. §2.7 Context menu: ten entries — NOW (R14)

Drop **Copy** from the menu. It stays on `Ctrl C`. The groups are:

1. Duplicate · Paste here
2. Align ▸ · Distribute ▸
3. Bring to front · Send to back · Lock · Hide
4. Zoom to selection
5. Remove from board

That is 10 entries. The empty-board menu is unchanged.

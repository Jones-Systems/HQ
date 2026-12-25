# renderer: state at the pause (written by the lead)

The usage limit stopped `renderer` before it could leave a note. This comes from its files and its last steps, and nothing was re-run.

- **Doing:** testing the design-boards findings. The verdict on design-boards-1 is finished (`verdicts/design-boards.md`). It was on design-boards-2 and starting on 3 and 4.
- **design-boards-2, partial, no verdict:** its last message says PR 333 still has the fault. Its trial fix failed because of its own mistake (a ref placed above the `panel` declaration in `projects/src/views/detail.ts`), and it was correcting that.
- **design-boards-3 to 8:** no verdict.
- **Fixes:** none started or committed. The tested trial fix for design-boards-1 and 6 is `trial-fixes/design-boards-1-and-6.patch`.
- **Own findings:** complete, in `findings/renderer.md`. Its failing tests are on this branch.

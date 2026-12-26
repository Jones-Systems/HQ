import type { NewItemFields } from '../core';
import type { Feedback } from '../board/feedback';
import { DRAFT_LABEL, draftScopeNote, type DraftStore } from './drafts';

// Both capture fields are empty from the moment a title is sent, so what is typed from then on is the next title and
// never has to be told apart from the one on its way. A title that was not saved goes back into its field; if the
// person has moved on by then, it is reported here with its text.

/** Keeps a capture as an HQ draft, by the person's explicit choice. Throws when this device cannot take it. */
export function keepAsHqDraft(feedback: Feedback, drafts: DraftStore, fields: NewItemFields): void {
  drafts.add(fields);
  feedback.push({ message: `Kept “${fields.title.trim()}” as an HQ draft`, meta: `${DRAFT_LABEL} · ${draftScopeNote(drafts.getState())}`, tone: 'info' });
}

export function reportUnsaved(feedback: Feedback, drafts: DraftStore, fields: NewItemFields, reason: string): void {
  feedback.push({
    tone: 'warning', message: `Not saved: “${fields.title.trim()}”`, meta: reason,
    action: { label: 'Keep as HQ draft', onAction: () => {
      try { keepAsHqDraft(feedback, drafts, fields); }
      catch (cause) { reportUnsaved(feedback, drafts, fields, cause instanceof Error ? cause.message : reason); }
    } },
  });
}

export const UNREACHABLE = 'The Planner is unreachable; nothing was saved.';

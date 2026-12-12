import { RIGHTS_BASES, type Rights, type RightsBasis } from '../../../imports/src/contract.ts';
import { isBoundedText } from '../../../imports/src/media.ts';

export interface RightsDraft {
  readonly basis: RightsBasis | '';
  readonly holder: string;
  readonly license: string;
  readonly attribution: string;
}

/** Report the next missing detail without treating a blank statement as a disabled picker. */
export function importRightsHelp(draft: RightsDraft): string | null {
  if (draft.basis === '' || !RIGHTS_BASES.includes(draft.basis)) return 'Choose a rights basis and name the rights holder to pick images.';
  if (typeof draft.holder !== 'string' || !draft.holder.trim()) return 'Enter the name of the person or organization that holds the rights.';
  if (draft.basis === 'licensed' && (typeof draft.license !== 'string' || !draft.license.trim())) return 'Enter the license that covers these images.';
  if (!isBoundedText(draft.holder) || (draft.license !== '' && !isBoundedText(draft.license))
    || (draft.attribution !== '' && !isBoundedText(draft.attribution))) {
    return 'Use up to 300 characters per field. Remove extra spaces at the beginning or end.';
  }
  return null;
}

/** No implicit rights claim: the picker needs an explicit, complete statement. */
export function selectedImportRights(draft: RightsDraft): Rights | null {
  if (draft.basis === '' || importRightsHelp(draft) !== null) return null;
  return { basis: draft.basis, holder: draft.holder,
    ...(draft.license === '' ? {} : { license: draft.license }),
    ...(draft.attribution === '' ? {} : { attribution: draft.attribution }) };
}

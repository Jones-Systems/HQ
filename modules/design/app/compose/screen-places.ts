import type { ProjectContent } from '../../projects/src/content.ts';
import type { Screen } from '../../flows/src/contract.ts';
import type { Walkthrough } from './screen-actions.ts';

type Capture = { project: string; version: string; digest: string };
type Step = Capture & { entry: string; flow: string | null; screen: string };
type Place = Capture | Step;
const text = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0 && value.length <= 256 && !/[\u0000-\u001f\u007f]/u.test(value);
function valid(value: unknown): value is Place {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const place = value as Partial<Step>;
  if (!text(place.project) || !text(place.version) || !text(place.digest)) return false;
  return 'entry' in place ? Object.keys(place).length === 6 && text(place.entry) && text(place.screen)
    && (place.flow === null || text(place.flow)) : Object.keys(place).length === 3;
}

/** Keep only positions. A saved preference cannot supply a title, open a URL or change the source of a capture. */
export function createScreenPlaces(load: () => unknown, store: (places: Place[]) => void) {
  function recent(): Place[] {
    const list = load();
    return Array.isArray(list) ? list.slice(0, 24).filter(valid) : [];
  }

  function remember(place: Place) {
    if (!valid(place)) return;
    const others = recent().filter(item => item.project !== place.project || ('entry' in place) !== ('entry' in item));
    store([place, ...others.slice(0, 23)]);
  }

  return {
    review(content: ProjectContent) {
      const found = recent().find(item => item.project === content.projectId && !('entry' in item));
      return found && content.versions.find(v => v.id === found.version && v.capture.captureDigest === found.digest)?.id;
    },
    mark(project: string, version: string, digest: string) {
      remember({ project, version, digest });
    },
    playback(content: ProjectContent, entry: string, choices: readonly Walkthrough[]) {
      const found = recent().find((item): item is Step =>
        'entry' in item && item.project === content.projectId && item.entry === entry);
      if (!found || !content.versions.some(v => v.id === found.version && v.capture.captureDigest === found.digest)) return;
      for (const [index, choice] of choices.entries()) {
        if (choice.flow.projectId.toString() !== found.project || (choice.saved ? choice.flow.id : null) !== found.flow) continue;
        const position = choice.flow.screens.findIndex(s => s.id === found.screen && s.versionId === found.version
          && s.captureDigest === found.digest);
        if (position >= 0) return { index, position };
      }
    },
    step(entry: string, { flow, saved }: Walkthrough, screen: Screen) {
      if (screen.captureDigest) remember({ project: flow.projectId, version: screen.versionId, digest: screen.captureDigest,
        entry, flow: saved ? flow.id : null, screen: screen.id });
    },
  };
}

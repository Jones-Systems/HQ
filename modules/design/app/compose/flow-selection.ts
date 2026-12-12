import type { JsonValue, SectionStateHandle } from '../../ui/contract.ts';
import type { FlowDocument, ScreenId } from '../../flows/src/contract.ts';

/** Bounded UI state only. A route can select a flow, but only a screen still in it can be restored. */
type Place = { readonly project: string; readonly flow: string; readonly screen: string };
const record = (value: JsonValue | undefined): value is Record<string, JsonValue> =>
  value != null && typeof value === 'object' && !Array.isArray(value);

export function flowPlaces(state: SectionStateHandle): readonly Place[] {
  const data = state.read();
  if (!record(data) || !Array.isArray(data.flowPlaces)) return [];
  const places: Place[] = [];
  for (const value of data.flowPlaces.slice(0, 12)) {
    if (record(value) && typeof value.project === 'string' && typeof value.flow === 'string' && typeof value.screen === 'string') {
      places.push({ project: value.project, flow: value.flow, screen: value.screen });
    }
  }
  return places;
}

export function rememberedScreen(places: readonly Place[], flow: FlowDocument): ScreenId | undefined {
  const place = places.find((item) => item.project === flow.projectId && item.flow === flow.id);
  return flow.screens.find((item) => item.id === place?.screen)?.id;
}

export function rememberScreen(state: SectionStateHandle, places: readonly Place[], flow: FlowDocument, screen: ScreenId): readonly Place[] {
  const latest = places[0];
  if (latest?.project === flow.projectId && latest.flow === flow.id && latest.screen === screen) return places;
  const next = [{ project: flow.projectId, flow: flow.id, screen },
    ...places.filter((item) => item.project !== flow.projectId || item.flow !== flow.id).slice(0, 11)];
  const data = state.read();
  if (data == null || record(data)) state.write({ ...data, flowPlaces: next });
  return next;
}

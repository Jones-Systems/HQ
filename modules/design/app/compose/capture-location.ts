/** Saved version bindings join the path and search with the hash used as live state. */
export function splitCaptureLocation(location: string): { readonly route: string; readonly state: string } {
  const hash = location.indexOf('#');
  return hash < 0 ? { route: location, state: '' } : { route: location.slice(0, hash), state: location.slice(hash) };
}

/** Older live flows stored the current fragment separately as a JSON string. Other states are design labels. */
export function flowVersionLocation(screen: { readonly route: string; readonly state: string }): string {
  if (screen.route.includes('#') || !screen.state.startsWith('"#')) return screen.route;
  try {
    const fragment: unknown = JSON.parse(screen.state);
    return typeof fragment === 'string' && fragment.startsWith('#') ? screen.route + fragment : screen.route;
  } catch { return screen.route; }
}

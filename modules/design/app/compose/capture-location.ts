/** Saved version bindings join the path and search with the hash used as live state. */
export function splitCaptureLocation(location: string): { readonly route: string; readonly state: string } {
  const hash = location.indexOf('#');
  return hash < 0 ? { route: location, state: '' } : { route: location.slice(0, hash), state: location.slice(hash) };
}

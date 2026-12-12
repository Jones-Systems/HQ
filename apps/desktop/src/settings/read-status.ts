/** Bound a status read even when the bridge stops responding. A timeout says nothing about a write. */
export async function readStatus<T>(read: () => Promise<T>): Promise<T | undefined> {
  let timer: number | undefined;
  try {
    return await Promise.race([
      read(),
      new Promise<undefined>(resolve => { timer = window.setTimeout(() => resolve(undefined), 10_000); }),
    ]);
  } catch {
    return undefined;
  } finally {
    window.clearTimeout(timer);
  }
}

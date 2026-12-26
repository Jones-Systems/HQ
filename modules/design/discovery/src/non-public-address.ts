/** HTTP(S) URL parsing canonicalizes alternate IPv4 spellings and compresses IPv6 literals. */
export function isNonPublicAddress(url: URL): boolean {
  let host = url.hostname.toLowerCase().replace(/\.+$/u, '');
  // Multiple trailing dots can make the URL parser treat a short IPv4 literal as a name.
  if (url.hostname.endsWith('..')) {
    try { host = new URL('https://' + host).hostname; } catch { return true; }
  }
  if (host.startsWith('[')) {
    const ip = host.slice(1, -1);
    // Unique-local and link-local prefixes occupy the first 7 and 10 bits.
    const first = ip.startsWith('::') ? 0 : Number.parseInt(ip, 16);
    if ((first & 0xfe00) === 0xfc00 || (first & 0xffc0) === 0xfe80) return true;
    // The /96 prefixes leave at most two words after compression. ::/96
    // includes both the unspecified address and loopback.
    return /^(?:64:ff9b)?::(?:[\da-f]{1,4}(?::[\da-f]{1,4})?)?$/u.test(ip)
      || /^::ffff:[\da-f]{1,4}:[\da-f]{1,4}$/u.test(ip);
  }
  if (/^\d+\.\d+\.\d+\.\d+$/u.test(host)) {
    const [a, b = 0] = host.split('.').map(Number);
    return a === 0 || a === 10 || a === 127
      || (a === 169 && b === 254) || (a === 192 && b === 168)
      || (a === 172 && b >= 16 && b <= 31)
      || (a === 100 && b >= 64 && b <= 127)
      || (a === 198 && (b === 18 || b === 19));
  }
  return ['localhost', 'localhost.localdomain', 'ip6-localhost', 'ip6-loopback'].includes(host)
    || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal');
}

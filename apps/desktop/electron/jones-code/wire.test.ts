import { expect, it, vi } from 'vitest';
import { boundedResponse, createMcpClient } from './wire';
it('initializes once and maps the closed tool result without retry', async () => {
  const requests: Record<string, unknown>[] = [];
  const fetcher = vi.fn(async (_url: unknown, init?: RequestInit) => {
    const request = JSON.parse(String(init?.body)); requests.push(request);
    if (request.method === 'notifications/initialized') return new Response(null, { status: 202 });
    return Response.json({ jsonrpc: '2.0', id: request.id, result: request.method === 'initialize' ? {} : { structuredContent: { state: 'absent' } } });
  });
  const client = createMcpClient({ base: 'https://example.com', token: async () => 'synthetic-token', unauthorized: vi.fn(), fetch: fetcher as typeof fetch });
  expect(await client.call('t3_thread_launch_lookup', { clientRequestId: 'key' })).toEqual({ state: 'absent' });
  expect(requests.map(request => request.method)).toEqual(['initialize', 'notifications/initialized', 'tools/call']);
  await client.call('t3_thread_launch_lookup', { clientRequestId: 'key' }); expect(fetcher).toHaveBeenCalledTimes(4);
});
it('invalidates authorization on 401 and makes no consent or retry call', async () => {
  const unauthorized = vi.fn(), fetcher = vi.fn(async () => new Response(null, { status: 401 }));
  const client = createMcpClient({ base: 'https://example.com', token: async () => 'synthetic', unauthorized, fetch: fetcher as typeof fetch });
  await expect(client.call('t3_project_list', {})).rejects.toThrow('needs-authorization'); expect(fetcher).toHaveBeenCalledTimes(1); expect(unauthorized).toHaveBeenCalledOnce();
});
it('bounds response bytes regardless of missing content-length', async () => { await expect(boundedResponse(new Response('a'.repeat(20)), 10)).rejects.toThrow('oversized'); });
it('reads the public descriptor without a tools inventory and refuses apparently valid data in MCP errors', async () => {
  const methods: string[] = [];
  const fetcher = vi.fn(async (url: URL, init: RequestInit) => {
    if (url.pathname === '/.well-known/t3/environment') {
      expect(init.headers).toBeUndefined();
      return Response.json({ environmentId: 'fixture' });
    }
    const request = JSON.parse(String(init.body));
    methods.push(request.method);
    if (request.method === 'notifications/initialized') return new Response(null, { status: 202 });
    const structuredContent = request.params.name === 't3_thread_send' ? { code: 'thread_not_sendable' } : { environmentId: 'fixture' };
    return Response.json({ jsonrpc: '2.0', id: request.id, result: request.method === 'initialize' ? {} : { isError: true, structuredContent } });
  });
  const client = createMcpClient({ base: 'https://fixture.example/', token: async () => 'synthetic', unauthorized: vi.fn(), fetch: fetcher as typeof fetch });
  expect(await client.inspect!({ descriptorOnly: true, signal: new AbortController().signal })).toMatchObject({ descriptor: { environmentId: 'fixture' } });
  await expect(client.call('t3_environment_read', {})).rejects.toThrow('MCP tool unavailable');
  expect(await client.call('t3_thread_send', {})).toEqual({ code: 'thread_not_sendable' });
  expect(methods).toEqual(['initialize', 'notifications/initialized', 'tools/call', 'tools/call']);
});
/** A receiver that hands out sessions and refuses unknown ones, as the MCP transport requires after a restart. */
function receiver() {
  const methods: string[] = []; let session = 0, reachable = true;
  const fetcher = vi.fn(async (_url: unknown, init: RequestInit) => {
    if (!reachable) throw new TypeError('fetch failed');
    const request = JSON.parse(String(init.body)), sent = (init.headers as Record<string, string>)['mcp-session-id'];
    methods.push(request.method);
    if (request.method === 'initialize') return Response.json({ jsonrpc: '2.0', id: request.id, result: {} }, { headers: { 'mcp-session-id': `session-${++session}` } });
    if (sent !== `session-${session}`) return new Response(null, { status: 404 });
    if (request.method === 'notifications/initialized') return new Response(null, { status: 202 });
    return Response.json({ jsonrpc: '2.0', id: request.id, result: { structuredContent: { projects: [] } } });
  });
  const client = createMcpClient({ base: 'https://example.com', token: async () => 'synthetic', unauthorized: vi.fn(), fetch: fetcher as typeof fetch });
  return { client, methods, reach: (value: boolean) => { reachable = value; }, restart: () => { session += 1; } };
}
it('connects on the next call when the receiver could not be reached the first time', async () => {
  const { client, reach } = receiver();
  reach(false); await expect(client.call('t3_project_list', {})).rejects.toThrow('fetch failed');
  reach(true); expect(await client.call('t3_project_list', {})).toEqual({ projects: [] });
});
it('starts a new session after the receiver restarted, and never sends the refused call again by itself', async () => {
  const { client, methods, restart } = receiver();
  await client.call('t3_project_list', {}); restart(); methods.length = 0;
  await expect(client.call('t3_thread_send', {})).rejects.toThrow('MCP response unavailable');
  expect(methods).toEqual(['tools/call']);
  expect(await client.call('t3_project_list', {})).toEqual({ projects: [] });
  expect(methods).toEqual(['tools/call', 'initialize', 'notifications/initialized', 'tools/call']);
});

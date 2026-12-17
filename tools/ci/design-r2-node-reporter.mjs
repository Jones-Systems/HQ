// Keep machine-readable evidence on a separate stream from test output.
export default async function* report(events) {
  for await (const { type, data } of events) {
    if (type === 'test:pass' || type === 'test:fail') {
      yield JSON.stringify({
        file: data.file, name: data.name, line: data.line, column: data.column,
        nesting: data.nesting, type: data.details?.type,
        status: data.skip ? 'skipped' : data.todo ? 'todo' : type === 'test:pass' ? 'passed' : 'failed',
      }) + '\n';
    }
    if (type === 'test:summary' && !data.file) {
      yield JSON.stringify({ summary: data.counts, success: data.success }) + '\n';
    }
  }
}

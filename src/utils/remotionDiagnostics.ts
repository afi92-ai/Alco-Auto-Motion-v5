export function formatDiagnostics(report: unknown): string {
  return JSON.stringify(report, (key, value) => {
    if (/api.?key|token|secret|authorization|credential|cookie|password/i.test(key)) return undefined;
    if (typeof value !== 'string') return value;
    return value
      .replace(/\b[A-Za-z]:[\\/][^\r\n"'<>]+|\/(?:home|Users|tmp|var\/tmp)\/[^\r\n"'<>]+/g, '[PATH OMITTED]')
      .replace(/\b(?:https?:\/\/|blob:|file:\/\/)[^\s"'<>]+/gi, '[URL OMITTED]')
      .replace(/\b(?:Bearer\s+|(?:api.?key|access.?token|password|secret)\s*[:=]\s*)[^\s,;"']+/gi, '[REDACTED]')
      .replace(/\b(?:AIza[\w-]{30,}|sk-[\w-]{16,}|gh[pousr]_[\w-]{16,}|eyJ[\w-]+\.[\w-]+\.[\w-]+)\b/g, '[REDACTED]');
  }, 2);
}

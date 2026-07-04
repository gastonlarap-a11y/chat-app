/** Minimal cookie-header parser for the WS handshake (cookie-parser is HTTP-only). */
export function parseCookieHeader(
  header: string | undefined,
): Record<string, string> {
  const result: Record<string, string> = {};
  if (!header) {
    return result;
  }
  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator === -1) {
      continue;
    }
    const key = part.slice(0, separator).trim();
    if (key) {
      result[key] = decodeURIComponent(part.slice(separator + 1).trim());
    }
  }
  return result;
}

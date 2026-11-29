/** Reads a dotted path from an unknown JSON value (supertest bodies are untyped). */
export function at(value: unknown, path: string): unknown {
  let cur: unknown = value;
  for (const key of path.split('.')) {
    if (typeof cur !== 'object' || cur === null) return undefined;
    cur = (cur as Record<string, unknown>)[key];
  }
  return cur;
}

export function errCode(res: { body: unknown }): unknown {
  return at(res.body, 'error.code');
}

export function str(value: unknown, path: string): string {
  const v = at(value, path);
  if (typeof v !== 'string') throw new Error(`expected string at ${path}, got ${typeof v}`);
  return v;
}

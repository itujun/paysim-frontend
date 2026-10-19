const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** Bentuk UUID (versi apa pun) — sama dengan yang diterima `uuid.Parse` di backend untuk path id. */
export function isUUID(value: string): boolean {
  return UUID_RE.test(value)
}

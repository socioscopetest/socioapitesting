/** Parse upstream publication dates without confusing Unix seconds with milliseconds. */
export function parseDigestPublishedDate(value: unknown): Date | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    const timestamp = Math.abs(value) < 100_000_000_000 ? value * 1000 : value;
    const parsed = new Date(timestamp);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  if (typeof value !== 'string' || !value.trim()) return null;
  const normalized = value.trim();
  if (/^\\d{10}(?:\\d{3})?$/.test(normalized)) {
    const numeric = Number(normalized);
    const timestamp = normalized.length === 10 ? numeric * 1000 : numeric;
    const parsed = new Date(timestamp);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

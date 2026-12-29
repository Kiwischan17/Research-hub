/**
 * Defensive URL and CSV sanitizers for untrusted or user-supplied strings.
 * Prevents javascript:/data:/vbscript: DOM XSS and spreadsheet formula injection (CWE-79, CWE-1236).
 */

export function toSafeExternalUrl(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function toSafeImageSrc(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  // Allow only raster base64 data URLs (never image/svg+xml or text/html)
  if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  if (trimmed.startsWith("/avatars/") && !trimmed.includes("..") && !trimmed.includes("\\")) {
    return trimmed;
  }
  return toSafeExternalUrl(trimmed);
}

export function sanitizeCsvCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (str.length > 0 && ["=", "+", "-", "@", "\t", "\r"].includes(str[0])) {
    return `'${str}`;
  }
  return str;
}

import { useState } from "react";

export const DEFAULT_AVATARS: string[] = Array.from(
  { length: 30 },
  (_, idx) => `/avatars/avatar-${String(idx + 1).padStart(2, "0")}.svg`
);

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function getDefaultAvatarUrl(seed?: string | null): string {
  const key = (seed || "researchos").trim().toLowerCase();
  return DEFAULT_AVATARS[hashSeed(key) % DEFAULT_AVATARS.length];
}

export function resolveAvatarUrl(avatarUrl?: string | null, seed?: string | null): string {
  if (avatarUrl && avatarUrl.trim()) return avatarUrl.trim();
  return getDefaultAvatarUrl(seed);
}

export function getInitials(name?: string | null): string {
  if (!name) return "U";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

interface UserAvatarProps {
  name?: string | null;
  avatarUrl?: string | null;
  seed?: string | null;
  size?: number;
  className?: string;
  decorative?: boolean;
}

export function UserAvatar({
  name,
  avatarUrl,
  seed,
  size = 28,
  className = "",
  decorative = false,
}: UserAvatarProps) {
  const [failed, setFailed] = useState(false);
  const src = resolveAvatarUrl(avatarUrl, seed || name);

  if (failed) {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-full shrink-0 border border-[var(--border-subtle)] bg-[var(--surface-panel)] text-[var(--text-primary)] font-semibold select-none ${className}`}
        style={{ width: size, height: size, fontSize: Math.max(9, Math.round(size * 0.36)) }}
        aria-hidden={decorative ? "true" : undefined}
        title={name ?? undefined}
      >
        {getInitials(name)}
      </span>
    );
  }

  return (
    <img
      src={src}
      alt={decorative ? "" : name || "Ảnh đại diện"}
      aria-hidden={decorative ? "true" : undefined}
      title={name ?? undefined}
      width={size}
      height={size}
      loading="lazy"
      onError={() => setFailed(true)}
      className={`rounded-full object-cover shrink-0 border border-[var(--border-subtle)] bg-[var(--surface-panel)] ${className}`}
      style={{ width: size, height: size }}
    />
  );
}

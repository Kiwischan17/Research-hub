import { LibraryEntryItem } from "../../shared/api/client";

const PALETTES = [
  { bg: "#222174", fg: "#F6FBFA", accent: "#5DEA90", subtle: "rgba(246, 251, 250, 0.16)" },
  { bg: "#2A28AD", fg: "#F6FBFA", accent: "#FBF09E", subtle: "rgba(251, 240, 158, 0.22)" },
  { bg: "#45214D", fg: "#F6FBFA", accent: "#E23D8B", subtle: "rgba(226, 61, 139, 0.26)" },
  { bg: "#151525", fg: "#F6FBFA", accent: "#5DEA90", subtle: "rgba(93, 234, 144, 0.22)" },
];

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

interface PaperCoverSvgProps {
  entry: LibraryEntryItem;
  size?: "sm" | "md" | "lg";
}

export function PaperCoverSvg({ entry, size = "md" }: PaperCoverSvgProps) {
  const seed = hashString(entry.id || entry.title);
  const palette = PALETTES[seed % PALETTES.length];
  const pattern = seed % 4;

  return (
    <div
      className={`m01-cover m01-cover-${size}`}
      style={{ backgroundColor: palette.bg, color: palette.fg }}
      aria-hidden="true"
    >
      <svg className="m01-cover-art" viewBox="0 0 160 210" fill="none">
        {pattern === 0 && (
          <>
            <circle cx="122" cy="54" r="46" stroke={palette.subtle} strokeWidth="1" />
            <circle cx="122" cy="54" r="30" stroke={palette.accent} strokeWidth="0.9" strokeOpacity="0.65" />
            <circle cx="122" cy="54" r="14" stroke={palette.subtle} strokeWidth="1" />
            <line x1="20" y1="54" x2="145" y2="54" stroke={palette.subtle} strokeWidth="0.8" strokeDasharray="3 3" />
          </>
        )}
        {pattern === 1 && (
          <>
            <path d="M12 165 C 45 95, 95 140, 148 45" stroke={palette.accent} strokeWidth="1.1" strokeOpacity="0.7" />
            <path d="M12 180 C 55 110, 105 155, 148 65" stroke={palette.subtle} strokeWidth="1" />
            <circle cx="102" cy="96" r="3.5" fill={palette.accent} />
          </>
        )}
        {pattern === 2 && (
          <>
            <rect x="24" y="28" width="112" height="112" stroke={palette.subtle} strokeWidth="0.9" transform="rotate(12 80 84)" />
            <rect x="38" y="42" width="84" height="84" stroke={palette.accent} strokeWidth="0.9" strokeOpacity="0.6" transform="rotate(24 80 84)" />
            <circle cx="80" cy="84" r="4" fill={palette.accent} />
          </>
        )}
        {pattern === 3 && (
          <>
            <path d="M16 40 Q 80 120 144 40" stroke={palette.subtle} strokeWidth="1" />
            <path d="M16 70 Q 80 150 144 70" stroke={palette.accent} strokeWidth="1" strokeOpacity="0.65" />
            <path d="M16 100 Q 80 180 144 100" stroke={palette.subtle} strokeWidth="1" />
          </>
        )}
      </svg>

      <div className="m01-cover-top">
        <span>{entry.published_year ?? "ARCHIVE"}</span>
        <span>{entry.reading_status === "synthesized" ? "✓" : "·"}</span>
      </div>

      <div className="m01-cover-bottom">
        <strong className="font-display">{entry.title}</strong>
        <small>{entry.authors[0] || entry.venue || "Tài liệu nghiên cứu"}</small>
      </div>
    </div>
  );
}

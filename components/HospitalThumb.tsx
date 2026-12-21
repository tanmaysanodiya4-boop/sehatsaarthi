import React from "react";

type HospitalKind = "government" | "trust" | "private";

const PALETTE: Record<HospitalKind, { sky: [string, string]; wall: string; roof: string; accent: string }> = {
  government: { sky: ["#DBEAFE", "#EFF6FF"], wall: "#F8FAFC", roof: "#1D4ED8", accent: "#2563EB" },
  trust: { sky: ["#FFEDD5", "#FFF7ED"], wall: "#FFFBF5", roof: "#C2410C", accent: "#EA580C" },
  private: { sky: ["#CCFBF1", "#F0FDFA"], wall: "#FFFFFF", roof: "#0F766E", accent: "#0D9488" },
};

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/**
 * Small illustrated hospital "photo" (no real photos exist in the data).
 * Building shape varies by type and a stable hash of the id, so cards look distinct.
 * Marked as an illustration for screen readers and on hover.
 */
export function HospitalThumb({
  id,
  name,
  type,
  className = "h-16 w-16",
}: {
  id: string;
  name: string;
  type: HospitalKind;
  className?: string;
}) {
  const p = PALETTE[type] ?? PALETTE.private;
  const h = hash(id);
  const floors = 2 + (h % 3); // 2-4 floors
  const wings = h % 2 === 0;
  const gid = `hs-${id.replace(/[^a-zA-Z0-9]/g, "")}`;
  const bodyTop = 64 - floors * 11;
  const windows: React.ReactNode[] = [];
  for (let f = 0; f < floors; f++) {
    for (let c = 0; c < 4; c++) {
      if (f === 0 && (c === 1 || c === 2)) continue; // door gap
      windows.push(
        <rect
          key={`${f}-${c}`}
          x={28 + c * 7.5}
          y={bodyTop + 4 + f * 11}
          width={4.5}
          height={5}
          rx={0.8}
          fill={(h >> (f + c)) % 3 === 0 ? "#FDE68A" : "#BFDBFE"}
        />
      );
    }
  }

  return (
    <svg
      viewBox="0 0 96 80"
      role="img"
      aria-label={`Illustration of ${name}`}
      className={`shrink-0 overflow-hidden rounded-xl ${className}`}
      preserveAspectRatio="xMidYMid slice"
    >
      <title>Illustration, not a real photo</title>
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={p.sky[0]} />
          <stop offset="1" stopColor={p.sky[1]} />
        </linearGradient>
      </defs>
      <rect width="96" height="80" fill={`url(#${gid})`} />
      {/* sun / cloud */}
      <circle cx={h % 2 ? 80 : 16} cy="14" r="6" fill="#FEF3C7" />
      {/* ground */}
      <rect y="64" width="96" height="16" fill="#D1FAE5" />
      <rect x="44" y="64" width="8" height="16" fill="#E2E8F0" />
      {/* wings */}
      {wings && (
        <>
          <rect x="10" y="44" width="16" height="20" fill={p.wall} stroke="#CBD5E1" strokeWidth="0.8" />
          <rect x="70" y="44" width="16" height="20" fill={p.wall} stroke="#CBD5E1" strokeWidth="0.8" />
          <rect x="13" y="49" width="4" height="4" rx="0.6" fill="#BFDBFE" />
          <rect x="19" y="49" width="4" height="4" rx="0.6" fill="#BFDBFE" />
          <rect x="73" y="49" width="4" height="4" rx="0.6" fill="#BFDBFE" />
          <rect x="79" y="49" width="4" height="4" rx="0.6" fill="#BFDBFE" />
        </>
      )}
      {/* main block */}
      <rect x="24" y={bodyTop} width="48" height={64 - bodyTop} fill={p.wall} stroke="#CBD5E1" strokeWidth="0.8" />
      <rect x="22" y={bodyTop - 3} width="52" height="4" rx="1" fill={p.roof} />
      {windows}
      {/* door */}
      <rect x="42" y="55" width="12" height="9" rx="1" fill={p.accent} opacity="0.85" />
      {/* red cross sign */}
      <g transform={`translate(48 ${bodyTop - 10})`}>
        <rect x="-6" y="-6" width="12" height="12" rx="2.5" fill="#FFFFFF" stroke="#FCA5A5" strokeWidth="0.8" />
        <rect x="-1.6" y="-4" width="3.2" height="8" fill="#DC2626" />
        <rect x="-4" y="-1.6" width="8" height="3.2" fill="#DC2626" />
      </g>
    </svg>
  );
}

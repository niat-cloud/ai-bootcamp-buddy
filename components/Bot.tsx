// The assistant's mascot: a small friendly robot in the NIAT colours. Drawn as SVG, so it stays
// sharp at any size and adds almost nothing to the page weight.

const MAROON = "#8c2822";
const MAROON_DARK = "#6f1f1a";
const CREAM = "#fbeee4";
const INK = "#1f2a44";
const GOLD = "#f2a541";
const BLUSH = "#f3b6a0";

/** Head only. Shared by the full mascot and the small chat avatar. */
function BotHead() {
  return (
    <g>
      {/* antenna */}
      <line x1="60" y1="11" x2="60" y2="22" stroke={MAROON_DARK} strokeWidth="3" strokeLinecap="round" />
      <circle cx="60" cy="8" r="5" fill={GOLD} />
      {/* ears */}
      <rect x="17" y="38" width="9" height="18" rx="4.5" fill={MAROON_DARK} />
      <rect x="94" y="38" width="9" height="18" rx="4.5" fill={MAROON_DARK} />
      {/* head and face panel */}
      <rect x="24" y="20" width="72" height="54" rx="20" fill={MAROON} />
      <rect x="32" y="28" width="56" height="38" rx="14" fill={CREAM} />
      {/* eyes: the group blinks */}
      <g className="bot-eyes">
        <ellipse cx="48" cy="44" rx="4.5" ry="5.5" fill={INK} />
        <ellipse cx="72" cy="44" rx="4.5" ry="5.5" fill={INK} />
        <circle cx="49.5" cy="42" r="1.5" fill="#ffffff" />
        <circle cx="73.5" cy="42" r="1.5" fill="#ffffff" />
      </g>
      {/* cheeks and smile */}
      <circle cx="40" cy="54" r="3" fill={BLUSH} />
      <circle cx="80" cy="54" r="3" fill={BLUSH} />
      <path d="M51 54 Q60 62 69 54" stroke={INK} strokeWidth="2.6" strokeLinecap="round" fill="none" />
    </g>
  );
}

/** The whole robot, waving. Used on the welcome screen. */
export function BotMascot({ size = 132 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={(size * 132) / 120}
      viewBox="0 0 120 132"
      role="img"
      aria-label="The AI Bootcamp assistant robot, waving hello"
      className="bot-float"
    >
      <ellipse cx="60" cy="126" rx="26" ry="4" fill={INK} opacity="0.08" className="bot-shadow" />
      {/* feet */}
      <rect x="44" y="108" width="13" height="12" rx="6" fill={MAROON_DARK} />
      <rect x="63" y="108" width="13" height="12" rx="6" fill={MAROON_DARK} />
      {/* left arm, resting */}
      <path d="M40 88 L27 101" stroke={MAROON} strokeWidth="7" strokeLinecap="round" />
      <circle cx="26" cy="102" r="5" fill={CREAM} stroke={MAROON} strokeWidth="2" />
      {/* right arm, waving */}
      <g className="bot-wave">
        <path d="M80 88 L96 73" stroke={MAROON} strokeWidth="7" strokeLinecap="round" />
        <circle cx="98" cy="71" r="5.5" fill={CREAM} stroke={MAROON} strokeWidth="2" />
      </g>
      {/* neck and body */}
      <rect x="54" y="70" width="12" height="10" fill={MAROON_DARK} />
      <rect x="38" y="78" width="44" height="34" rx="14" fill={MAROON} />
      <circle cx="60" cy="94" r="8" fill={CREAM} />
      <path d="M60 88.5 L61.8 92.2 L65.5 94 L61.8 95.8 L60 99.5 L58.2 95.8 L54.5 94 L58.2 92.2 Z" fill={GOLD} />
      <BotHead />
    </svg>
  );
}

/** Small round avatar shown next to the assistant's messages. */
export function BotAvatar() {
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-line bg-white" aria-hidden>
      <svg width="31" height="26" viewBox="14 0 92 78">
        <BotHead />
      </svg>
    </span>
  );
}

/** Small round avatar shown next to the user's messages. */
export function UserAvatar() {
  return (
    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-ink text-white" aria-hidden>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
        <circle cx="12" cy="8.5" r="4" />
        <path d="M4.5 20.5c0-4.100 3.400-6.500 7.500-6.500s7.500 2.400 7.500 6.500z" />
      </svg>
    </span>
  );
}

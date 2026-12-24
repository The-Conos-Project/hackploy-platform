import { useId } from "react";

/**
 * Language flags as inline SVG. Emoji flags are not used because Windows and
 * most Linux browsers render them as two letters ("UZ", "GB").
 */
export function Flag({ lang, className }: { lang: "uz" | "en"; className?: string }) {
  const id = useId().replace(/:/g, "");
  const common = {
    className,
    width: 20,
    height: 14,
    preserveAspectRatio: "xMidYMid slice",
    role: "img" as const,
    "aria-hidden": true,
    style: { borderRadius: 2, display: "block", flexShrink: 0, boxShadow: "0 0 0 1px rgba(127,127,127,.35)" },
  };
  if (lang === "uz") {
    const stars: [number, number][] = [];
    [[1.4, 3], [3.2, 4], [5.0, 5]].forEach(([y, n]) => {
      for (let i = 0; i < n; i++) stars.push([15.6 - i * 1.5, y]);
    });
    return (
      <svg viewBox="0 0 28 20" {...common}>
        <rect width="28" height="6.5" fill="#0099B5" />
        <rect y="6.5" width="28" height="7" fill="#fff" />
        <rect y="13.5" width="28" height="6.5" fill="#1EB53A" />
        <rect y="6.2" width="28" height="0.6" fill="#CE1126" />
        <rect y="13.2" width="28" height="0.6" fill="#CE1126" />
        <circle cx="5.2" cy="3.25" r="2.3" fill="#fff" />
        <circle cx="6.1" cy="3.25" r="2.05" fill="#0099B5" />
        {stars.map(([x, y]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r="0.42" fill="#fff" />
        ))}
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 60 30" {...common}>
      <clipPath id={`${id}t`}>
        <path d="M30,15 h30 v15 z v15 h-30 z h-30 v-15 z v-15 h30 z" />
      </clipPath>
      <rect width="60" height="30" fill="#012169" />
      <path d="M0,0 L60,30 M60,0 L0,30" stroke="#fff" strokeWidth="6" />
      <path d="M0,0 L60,30 M60,0 L0,30" clipPath={`url(#${id}t)`} stroke="#C8102E" strokeWidth="4" />
      <path d="M30,0 v30 M0,15 h60" stroke="#fff" strokeWidth="10" />
      <path d="M30,0 v30 M0,15 h60" stroke="#C8102E" strokeWidth="6" />
    </svg>
  );
}

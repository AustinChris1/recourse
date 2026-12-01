import { motion, useReducedMotion } from "framer-motion";

// The Return Path mark: stem and bowl, a leg that loops back, an arrowhead, the seal dot.
export const MARK = {
  body: "M20 49 V10 H34 A11 11 0 0 1 34 32 H20",
  leg: "M30 32 L44 47 Q48 55 39 56 H29",
  arrow: "M33 51.5 L28.5 56 L33 60.5",
  dot: { cx: 19, cy: 56, r: 4.5 },
};

// Hero mark sizes; the page's seal line starts at the dot, so its x and y are derived from the same geometry.
export const MARK_SIZE = { desktop: 260, mobile: 150 };
export const dotX = (size: number) => (MARK.dot.cx / 64) * size;
export const dotY = (size: number) => (MARK.dot.cy / 64) * size;

interface Props {
  size?: number;
  draw?: boolean;
  delay?: number;
  className?: string;
  title?: string;
}

export function Mark({ size = 40, draw = false, delay = 0, className = "", title }: Props) {
  const reduce = useReducedMotion();
  const animate = draw && !reduce;
  const seg = (d: string, start: number, dur: number) => (
    <motion.path
      d={d}
      initial={animate ? { pathLength: 0, opacity: 0 } : false}
      animate={{ pathLength: 1, opacity: 1 }}
      transition={{ pathLength: { delay: delay + start, duration: dur, ease: [0.65, 0, 0.35, 1] }, opacity: { delay: delay + start, duration: 0.01 } }}
    />
  );
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={className}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      fill="none"
      stroke="currentColor"
      strokeWidth={5}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {seg(MARK.body, 0, 0.9)}
      {seg(MARK.leg, 0.85, 0.55)}
      {seg(MARK.arrow, 1.35, 0.25)}
      <motion.circle
        {...MARK.dot}
        fill="var(--color-seal)"
        stroke="none"
        initial={animate ? { scale: 0 } : false}
        animate={{ scale: 1 }}
        style={{ transformOrigin: "19px 56px" }}
        transition={{ delay: delay + 1.55, type: "spring", stiffness: 520, damping: 14 }}
      />
    </svg>
  );
}

export function Wordmark({ className = "" }: { className?: string }) {
  return <span className={`font-display font-bold tracking-[-0.02em] ${className}`}>Recourse</span>;
}

// Brand logos as CSS masks, so a single-colour mark takes the surrounding text colour.
export function Logo({ name, label, className = "h-5 w-20" }: { name: string; label: string; className?: string }) {
  const url = `/logos/${name}.svg`;
  return (
    <span
      role="img"
      aria-label={label}
      className={`inline-block bg-current ${className}`}
      style={{ maskImage: `url(${url})`, WebkitMaskImage: `url(${url})`, maskRepeat: "no-repeat", WebkitMaskRepeat: "no-repeat", maskSize: "contain", WebkitMaskSize: "contain", maskPosition: "left center", WebkitMaskPosition: "left center" }}
    />
  );
}

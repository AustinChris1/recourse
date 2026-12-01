import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { BadgeCheck, Coins, DoorOpen, GitPullRequest, KeyRound, Undo2, type LucideIcon } from "lucide-react";
import { useLayoutEffect, useRef, type ReactNode } from "react";

gsap.registerPlugin(ScrollTrigger);

export interface Station {
  icon: LucideIcon;
  title: string;
  body: string;
  code: string;
  live?: ReactNode;
}

const H = 700;
const pos = (i: number) => ({ x: i % 2 === 0 ? 40 : 60, y: 70 + i * 100 });

// One continuous path through every station, ending in the mark's leg: down, then hooked back to a dot.
function desktopPath(n: number) {
  let d = `M 4.6 0 C 4.6 34, ${pos(0).x} 26, ${pos(0).x} ${pos(0).y}`;
  for (let i = 1; i < n; i++) {
    const a = pos(i - 1);
    const b = pos(i);
    d += ` C ${a.x} ${a.y + 55}, ${b.x} ${b.y - 55}, ${b.x} ${b.y}`;
  }
  const last = pos(n - 1);
  d += ` C ${last.x} ${last.y + 50}, ${last.x + 16} ${last.y + 74}, ${last.x - 4} ${last.y + 90} L ${last.x - 34} ${last.y + 90}`;
  return d;
}

export function Journey({ stations }: { stations: Station[] }) {
  const root = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ctx = gsap.context(() => {
      const paths = el.querySelectorAll<SVGPathElement>("[data-line]");
      const nodes = el.querySelectorAll<HTMLElement>("[data-station]");
      if (reduce) {
        gsap.set(paths, { strokeDashoffset: 0 });
        nodes.forEach((n) => n.classList.add("is-lit"));
        return;
      }
      gsap.fromTo(paths, { strokeDashoffset: 1 }, { strokeDashoffset: 0, ease: "none", scrollTrigger: { trigger: el, start: "top 72%", end: "bottom 72%", scrub: 0.5 } });
      nodes.forEach((n) =>
        ScrollTrigger.create({
          trigger: n,
          start: "top 72%",
          onEnter: () => n.classList.add("is-lit"),
          onLeaveBack: () => n.classList.remove("is-lit"),
        }),
      );
    }, el);
    return () => ctx.revert();
  }, [stations.length]);

  const last = pos(stations.length - 1);

  return (
    <div ref={root} className="relative mx-auto w-full max-w-[1240px] px-6">
      {/* desktop: the meandering line */}
      <div className="relative hidden md:block" style={{ height: stations.length * 330 + 220 }}>
        <svg className="absolute inset-0 h-full w-full overflow-visible" viewBox={`0 0 100 ${H}`} preserveAspectRatio="none" aria-hidden>
          <path d={desktopPath(stations.length)} fill="none" stroke="var(--color-line)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
          <path data-line d={desktopPath(stations.length)} pathLength={1} strokeDasharray="1" strokeDashoffset="1" fill="none" stroke="var(--color-seal)" strokeWidth={3} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
        <span className="absolute size-5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-seal shadow-[0_6px_24px_-4px_rgba(228,87,46,0.6)]" style={{ left: `${last.x - 34}%`, top: `${((last.y + 90) / H) * 100}%` }} aria-hidden />
        {stations.map((s, i) => {
          const p = pos(i);
          const left = p.x < 50;
          return (
            <div key={s.title} data-station className="group absolute inset-x-0" style={{ top: `${(p.y / H) * 100}%` }}>
              <span
                className="absolute grid size-12 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-2 border-line bg-ink text-mute transition-[background-color,border-color,color,box-shadow] duration-500 ease-out-expo group-[.is-lit]:border-seal group-[.is-lit]:bg-seal group-[.is-lit]:text-ink group-[.is-lit]:shadow-[0_8px_30px_-6px_rgba(228,87,46,0.55)]"
                style={{ left: `${p.x}%` }}
              >
                <s.icon className="size-5" aria-hidden />
              </span>
              <div
                className="absolute w-[34%] -translate-y-8 opacity-45 transition-[opacity,transform] duration-700 ease-out-expo group-[.is-lit]:translate-y-[-2.75rem] group-[.is-lit]:opacity-100"
                style={left ? { right: `${100 - p.x + 5}%` } : { left: `${p.x + 5}%` }}
              >
                <StationText s={s} />
              </div>
            </div>
          );
        })}
      </div>

      {/* mobile: a straight line down the left edge */}
      <ol className="relative flex flex-col gap-14 pl-12 md:hidden">
        <svg className="absolute left-[19px] top-0 h-full w-1 overflow-visible" viewBox="0 0 2 100" preserveAspectRatio="none" aria-hidden>
          <path d="M1 0 V100" stroke="var(--color-line)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
          <path data-line d="M1 0 V100" pathLength={1} strokeDasharray="1" strokeDashoffset="1" stroke="var(--color-seal)" strokeWidth={3} vectorEffect="non-scaling-stroke" />
        </svg>
        {stations.map((s) => (
          <li key={s.title} data-station className="group relative">
            <span className="absolute -left-12 top-0 grid size-10 place-items-center rounded-full border-2 border-line bg-ink text-mute transition-colors duration-500 group-[.is-lit]:border-seal group-[.is-lit]:bg-seal group-[.is-lit]:text-ink">
              <s.icon className="size-4" aria-hidden />
            </span>
            <div className="opacity-50 transition-opacity duration-700 group-[.is-lit]:opacity-100">
              <StationText s={s} />
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}

function StationText({ s }: { s: Station }) {
  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-[clamp(1.35rem,2.2vw,1.9rem)] font-semibold leading-[1.08] tracking-[-0.02em] text-balance">{s.title}</h3>
      <p className="max-w-[46ch] text-[0.98rem] leading-relaxed text-mute">{s.body}</p>
      <code className="w-fit max-w-full overflow-x-auto rounded-lg bg-ink-3 px-3 py-1.5 font-mono text-[0.78rem] text-paper/85">{s.code}</code>
      {s.live && <div className="text-sm text-paper">{s.live}</div>}
    </div>
  );
}

export const STATION_ICONS = { GitPullRequest, BadgeCheck, KeyRound, Coins, DoorOpen, Undo2 };

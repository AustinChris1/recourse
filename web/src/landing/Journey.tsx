import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import type { LucideIcon } from "lucide-react";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { dotX, MARK_SIZE } from "../shared/Mark";

gsap.registerPlugin(ScrollTrigger);

export interface Station {
  icon: LucideIcon;
  title: string;
  body: string;
  code: string;
  live?: ReactNode;
}

// Station layout in a 100 x 700 design space; the path is drawn in real pixels so dash math stays exact.
const H = 700;
const pos = (i: number) => ({ x: i % 2 === 0 ? 40 : 60, y: 70 + i * 100 });

function desktopPath(n: number, w: number, h: number, startX: number) {
  const X = (x: number) => (x / 100) * w;
  const Y = (y: number) => (y / H) * h;
  const p0 = pos(0);
  let d = `M ${startX} 0 C ${startX} ${Y(36)}, ${X(p0.x)} ${Y(24)}, ${X(p0.x)} ${Y(p0.y)}`;
  for (let i = 1; i < n; i++) {
    const a = pos(i - 1);
    const b = pos(i);
    d += ` C ${X(a.x)} ${Y(a.y + 55)}, ${X(b.x)} ${Y(b.y - 55)}, ${X(b.x)} ${Y(b.y)}`;
  }
  const l = pos(n - 1);
  d += ` C ${X(l.x)} ${Y(l.y + 50)}, ${X(l.x + 16)} ${Y(l.y + 74)}, ${X(l.x - 4)} ${Y(l.y + 90)} L ${X(l.x - 34)} ${Y(l.y + 90)}`;
  return d;
}

export function Journey({ stations }: { stations: Station[] }) {
  const root = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<{ w: number; h: number }>();

  useLayoutEffect(() => {
    const el = field.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const ctx = gsap.context(() => {
      const path = el.querySelector<SVGPathElement>("[data-line]");
      const spine = el.querySelector<HTMLElement>("[data-spine]");
      const nodes = el.querySelectorAll<HTMLElement>("[data-station]");
      if (reduce) {
        if (path) gsap.set(path, { strokeDashoffset: 0 });
        if (spine) gsap.set(spine, { scaleY: 1 });
        nodes.forEach((n) => n.classList.add("is-lit"));
        return;
      }
      const st = { trigger: el, start: "top 72%", end: "bottom 72%", scrub: 0.5 };
      if (path) gsap.fromTo(path, { strokeDashoffset: 1 }, { strokeDashoffset: 0, ease: "none", scrollTrigger: st });
      if (spine) gsap.fromTo(spine, { scaleY: 0 }, { scaleY: 1, ease: "none", scrollTrigger: st });
      nodes.forEach((n) =>
        ScrollTrigger.create({ trigger: n, start: "top 72%", onEnter: () => n.classList.add("is-lit"), onLeaveBack: () => n.classList.remove("is-lit") }),
      );
    }, el);
    return () => ctx.revert();
  }, [stations.length, size?.w, size?.h]);

  const last = pos(stations.length - 1);
  const d = size ? desktopPath(stations.length, size.w, size.h, dotX(MARK_SIZE.desktop)) : "";

  return (
    <div ref={root} className="relative mx-auto w-full max-w-[1240px] px-6">
      {/* desktop: the meandering line */}
      <div ref={field} className="relative hidden md:block" style={{ height: stations.length * 330 + 220 }}>
        {size && (
          <svg className="absolute inset-0 overflow-visible" width={size.w} height={size.h} viewBox={`0 0 ${size.w} ${size.h}`} aria-hidden>
            <path d={d} fill="none" stroke="var(--color-line)" strokeWidth={2} />
            <path data-line d={d} pathLength={1} strokeDasharray="1 1" strokeDashoffset="1" fill="none" stroke="var(--color-seal)" strokeWidth={3} strokeLinecap="round" />
          </svg>
        )}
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

      {/* mobile: a straight rule continuing from the mobile mark's dot */}
      <ol className="relative flex flex-col gap-14 pb-4 pl-[4.5rem] md:hidden" style={{ ["--spine" as string]: `${dotX(MARK_SIZE.mobile)}px` }}>
        <span className="absolute left-[calc(var(--spine)-1px)] top-0 h-full w-0.5 bg-line" aria-hidden />
        <span data-spine className="absolute left-[calc(var(--spine)-1.5px)] top-0 h-full w-[3px] origin-top rounded-full bg-seal" aria-hidden />
        {stations.map((s) => (
          <li key={s.title} data-station className="group relative">
            <span
              className="absolute top-0 grid size-8 -translate-x-1/2 place-items-center rounded-full border-2 border-line bg-ink text-mute transition-colors duration-500 group-[.is-lit]:border-seal group-[.is-lit]:bg-seal group-[.is-lit]:text-ink"
              style={{ left: `calc(var(--spine) - 4.5rem)` }}
            >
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

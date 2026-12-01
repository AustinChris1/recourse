import { AnimatePresence, motion } from "framer-motion";
import { ArrowUpRight, Check, CircleDashed, Loader2, Play, X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { BADGE_REST, FAILING_BADGE, getJson, type BadgeCheck } from "./api";
import { short } from "./format";

const LABELS: Record<string, string> = {
  on_chain_agent_found: "Agent exists in the CIS-8004 registry",
  status_active: "Agent is Active, not revoked",
  has_agent_uri: "An Agent Card URL is pinned",
  card_fetched: "The Agent Card is online",
  hash_matches_on_chain: "Card bytes match the on-chain SHA-256",
  badge_present: "Card carries the Concordium badge block",
  badge_well_formed: "Badge block is well-formed",
};
const ORDER = Object.keys(LABELS);

type State = { kind: "idle" } | { kind: "loading"; id: string } | { kind: "done"; id: string; result: BadgeCheck } | { kind: "error"; id: string; message: string };

interface Props {
  gatekeeperBadge?: string | null;
  explorer?: string;
  autoRun?: boolean;
  compact?: boolean;
  /** Inside another panel: no second card around the result list. */
  embedded?: boolean;
}

export function BadgeChecker({ gatekeeperBadge, explorer = "https://ccdexplorer.io/testnet", autoRun = false, compact = false, embedded = false }: Props) {
  const inputId = useId();
  const [value, setValue] = useState(gatekeeperBadge ?? FAILING_BADGE);
  const [state, setState] = useState<State>({ kind: "idle" });
  const ran = useRef(false);

  const run = async (id = value.trim()) => {
    if (!id) return;
    setValue(id);
    setState({ kind: "loading", id });
    try {
      const result = await getJson<BadgeCheck>(`/v1/check-badge/${encodeURIComponent(id)}`);
      setState({ kind: "done", id, result });
    } catch (e) {
      setState({ kind: "error", id, message: (e as Error).message });
    }
  };

  useEffect(() => {
    if (gatekeeperBadge && !ran.current) setValue(gatekeeperBadge);
    if (autoRun && !ran.current && (gatekeeperBadge !== undefined)) {
      ran.current = true;
      void run(gatekeeperBadge ?? FAILING_BADGE);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gatekeeperBadge, autoRun]);

  const result = state.kind === "done" ? state.result : undefined;
  const keys = result ? [...ORDER.filter((k) => k in result.checks), ...Object.keys(result.checks).filter((k) => !ORDER.includes(k))] : ORDER;

  return (
    <div className="flex flex-col gap-4">
      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          void run();
        }}
      >
        <label htmlFor={inputId} className="sr-only">
          Badge token address or Concordium account
        </label>
        <input
          id={inputId}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          spellCheck={false}
          autoComplete="off"
          placeholder="Badge, e.g. Mf22soLh1NuZYFgBK8iSs"
          className="min-w-0 flex-1 rounded-xl border border-line bg-ink px-4 py-3 font-mono text-sm text-paper placeholder:text-mute focus:border-seal focus:outline-none"
        />
        <button
          type="submit"
          disabled={state.kind === "loading" || !value.trim()}
          className="group inline-flex items-center justify-center gap-2 rounded-xl bg-seal px-5 py-3 font-medium text-ink transition-[transform,background-color] duration-200 ease-out-expo hover:bg-seal-soft active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50"
        >
          {state.kind === "loading" ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <Play className="size-4 transition-transform group-hover:translate-x-0.5" aria-hidden />}
          Run the gate
        </button>
      </form>

      <div className="flex flex-wrap gap-2 text-xs">
        {gatekeeperBadge && (
          <button type="button" onClick={() => void run(gatekeeperBadge)} className="rounded-full border border-line px-3 py-1.5 text-mute transition-colors hover:border-seal hover:text-paper">
            Recourse gatekeeper's badge
          </button>
        )}
        <button type="button" onClick={() => void run(FAILING_BADGE)} className="rounded-full border border-line px-3 py-1.5 text-mute transition-colors hover:border-seal hover:text-paper">
          A testnet agent whose card is offline
        </button>
      </div>

      <div aria-live="polite" className={embedded ? "border-t border-line" : "rounded-2xl border border-line bg-ink-2"}>
        <ul className={`divide-y divide-line/70 ${compact ? "text-sm" : ""} ${embedded ? "[&>li]:px-0" : ""}`}>
          {keys.map((k, i) => {
            const pass = result?.checks[k];
            return (
              <li key={k} className="flex items-center gap-3 px-4 py-2.5">
                <span className="grid size-5 place-items-center">
                  <AnimatePresence mode="wait" initial={false}>
                    {state.kind === "loading" ? (
                      <motion.span key="l" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                        <Loader2 className="size-4 animate-spin text-mute" aria-hidden />
                      </motion.span>
                    ) : result ? (
                      <motion.span key={`r${state.kind === "done" ? state.id : ""}`} initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ delay: i * 0.09, type: "spring", stiffness: 500, damping: 22 }}>
                        {pass ? <Check className="size-4 text-seal" aria-label="pass" /> : <X className="size-4 text-mute" aria-label="fail" />}
                      </motion.span>
                    ) : (
                      <CircleDashed key="i" className="size-4 text-line" aria-hidden />
                    )}
                  </AnimatePresence>
                </span>
                <span className={result && !pass ? "text-paper" : result ? "text-paper/90" : "text-mute"}>{LABELS[k] ?? k.replace(/_/g, " ")}</span>
              </li>
            );
          })}
        </ul>
        <div className={`border-t border-line py-3 text-sm ${embedded ? "" : "px-4"}`}>
          {state.kind === "idle" && <p className="text-mute">Checks run live against Concordium's hosted Agent Registry on testnet.</p>}
          {state.kind === "loading" && <p className="text-mute">Reading the registry contract and fetching the Agent Card…</p>}
          {state.kind === "error" && <p className="text-paper">{state.message}. Check the address and try again.</p>}
          {result && (
            <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: keys.length * 0.09 }} className="flex flex-col gap-2">
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className={`font-semibold ${result.badge_valid ? "text-seal" : "text-paper"}`}>{result.badge_valid ? "Verified by Concordium: the gate opens" : "Badge not valid: the gate stays shut"}</span>
                {result.on_chain?.owner_account && (
                  <a className="inline-flex items-center gap-1 font-mono text-xs text-mute hover:text-paper" href={`${explorer}/account/${result.on_chain.owner_account}`} target="_blank" rel="noreferrer">
                    owner {short(result.on_chain.owner_account, 8, 6)} <ArrowUpRight className="size-3" aria-hidden />
                  </a>
                )}
                <a className="inline-flex items-center gap-1 font-mono text-xs text-mute hover:text-paper" href={`${BADGE_REST}/${state.kind === "done" ? state.id : ""}`} target="_blank" rel="noreferrer">
                  raw JSON <ArrowUpRight className="size-3" aria-hidden />
                </a>
              </p>
              {result.issues?.slice(0, compact ? 1 : 3).map((iss) => (
                <p key={iss.field + iss.message} className="text-xs text-mute">
                  <span className="font-mono text-paper/80">{iss.field}</span> {iss.message}
                </p>
              ))}
            </motion.div>
          )}
        </div>
      </div>
    </div>
  );
}

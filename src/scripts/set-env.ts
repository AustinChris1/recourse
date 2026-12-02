import { setEnv } from "./envfile.js";

// Usage: pnpm env:set KEY=value [KEY=value ...]  (for non-secret values printed by the setup scripts)
const pairs = process.argv.slice(2).map((a) => a.split(/=(.*)/s, 2) as [string, string]);
setEnv(Object.fromEntries(pairs.filter(([k, v]) => k && v !== undefined)));
console.log(`set ${pairs.map(([k]) => k).join(", ")}`);
process.exit(0);

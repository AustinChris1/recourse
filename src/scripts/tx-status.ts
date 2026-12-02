import { TransactionHash } from "@concordium/web-sdk";
import { grpc } from "../chain/concordium.js";

// Usage: pnpm tx:status <transaction hash>  (prints the outcome and any reject reason)
const hash = process.argv[2];
if (!hash) {
  console.error("usage: pnpm tx:status <hash>");
  process.exit(1);
}
const status = await grpc().getBlockItemStatus(TransactionHash.fromHexString(hash));
console.log(JSON.stringify(status, (_k, v) => (typeof v === "bigint" ? v.toString() : v), 2).slice(0, 2500));
process.exit(0);

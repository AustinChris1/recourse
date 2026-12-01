import { randomBytes } from "node:crypto";
import { AccountAddress, buildBasicAccountSigner } from "@concordium/web-sdk";
import { x402Client, x402HTTPClient } from "@x402/core/client";
import { describe, expect, it } from "vitest";
import { config } from "../src/config.js";
import { TriagePayments } from "../src/gatekeeper/x402.js";

// Two real testnet account addresses (format only; nothing is signed or sent here).
const PAY_TO = "3dt3UMPzRASZndjmKpSWgCP2HhmoxZrgs8FDPtZjNHZzj13hhB";
const SPONSOR = "3whdieGHx43KKRwQYbC5pAUdmWZ61B7yreNRU9i36MtdCvajR8";
const signer = (b: string) => {
  const key = randomBytes(32).toString("hex");
  return { base58: b, address: AccountAddress.fromBase58(b), signer: buildBasicAccountSigner(key), privateKeyHex: key };
};

describe("x402 on Concordium (real @x402 packages, no network)", () => {
  it("refuses to run with the sponsor as the payee", () => {
    expect(() => new TriagePayments(signer(PAY_TO), signer(PAY_TO))).toThrow(/different accounts/);
  });

  it("issues a v2 PAYMENT-REQUIRED challenge naming the sponsor as fee payer", async () => {
    const payments = new TriagePayments(signer(PAY_TO), signer(SPONSOR));
    const { body, header } = await payments.paymentRequired({ amount: "1000000", asset: "CCD" }, "https://recourse.example/v1/attest", "triage fee");
    expect(body.x402Version).toBe(2);
    const offer = body.accepts[0]!;
    expect(offer).toMatchObject({ scheme: "exact", network: config.caip2, payTo: PAY_TO, amount: "1000000" });
    expect(offer.extra?.feePayer).toBe(SPONSOR);

    // The contributor side decodes the same challenge from the header.
    const http = new x402HTTPClient(new x402Client());
    const decoded = http.getPaymentRequiredResponse((n) => (n.toUpperCase() === "PAYMENT-REQUIRED" ? header : null));
    expect(decoded.accepts[0]?.payTo).toBe(PAY_TO);
  });

  it("rejects a malformed payment header without touching the chain", async () => {
    const payments = new TriagePayments(signer(PAY_TO), signer(SPONSOR));
    const r = await payments.settle({ amount: "1000000", asset: "CCD" }, "not-base64-json");
    expect(r.ok).toBe(false);
  });
});

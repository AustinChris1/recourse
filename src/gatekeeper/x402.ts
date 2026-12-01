import { toConcordiumFacilitatorSigner } from "@x402/concordium";
import { ExactConcordiumScheme as FacilitatorScheme } from "@x402/concordium/exact/facilitator";
import { ExactConcordiumScheme as ServerScheme } from "@x402/concordium/exact/server";
import { x402Facilitator } from "@x402/core/facilitator";
import { x402ResourceServer, type FacilitatorClient } from "@x402/core/server";
import { decodePaymentSignatureHeader, encodePaymentRequiredHeader, encodePaymentResponseHeader } from "@x402/core/http";
import type { PaymentPayload, PaymentRequired, PaymentRequirements, SettleResponse } from "@x402/core/types";
import { config } from "../config.js";
import type { CcdSigner } from "../chain/concordium.js";

export interface Fee {
  amount: string; // atomic units
  asset: string; // "CCD" or a PLT token id
}

// Recourse is its own facilitator: SPONSOR co-signs the agent's V1 sponsored tx and pays the fee.
export class TriagePayments {
  private readonly server: x402ResourceServer;
  private ready: Promise<void>;

  constructor(private readonly payTo: CcdSigner, sponsor: CcdSigner) {
    if (payTo.base58 === sponsor.base58) {
      throw new Error("SPONSOR and MAINTAINER must be different accounts (x402 rule 9: sponsor is never sender or recipient)");
    }
    const facSigner = toConcordiumFacilitatorSigner(sponsor.base58, sponsor.signer, {
      host: config.grpc.host,
      port: config.grpc.port,
      useTls: config.grpc.useTls,
      network: config.caip2,
    });
    const facilitator = new x402Facilitator().register(config.caip2, new FacilitatorScheme({ signer: facSigner }));
    const local: FacilitatorClient = {
      verify: (p, r) => facilitator.verify(p, r),
      settle: (p, r) => facilitator.settle(p, r),
      getSupported: async () => facilitator.getSupported() as Awaited<ReturnType<FacilitatorClient["getSupported"]>>,
    };
    this.server = new x402ResourceServer(local).register(config.caip2, new ServerScheme());
    this.ready = this.server.initialize();
  }

  async requirements(fee: Fee): Promise<PaymentRequirements[]> {
    await this.ready;
    return this.server.buildPaymentRequirements({
      scheme: "exact",
      network: config.caip2,
      payTo: this.payTo.base58,
      price: { amount: fee.amount, asset: fee.asset },
      maxTimeoutSeconds: 300,
    });
  }

  async paymentRequired(fee: Fee, url: string, description: string, error?: string): Promise<{ body: PaymentRequired; header: string }> {
    const reqs = await this.requirements(fee);
    const body = await this.server.createPaymentRequiredResponse(reqs, { url, description, mimeType: "application/json", serviceName: "Recourse" }, error);
    return { body, header: encodePaymentRequiredHeader(body) };
  }

  /** Verifies and settles a PAYMENT-SIGNATURE header against the fee. */
  async settle(fee: Fee, paymentHeader: string, allowedPayers?: string[]): Promise<
    { ok: true; settlement: SettleResponse; header: string; payload: PaymentPayload } | { ok: false; reason: string }
  > {
    let payload: PaymentPayload;
    try {
      payload = decodePaymentSignatureHeader(paymentHeader);
    } catch (err) {
      return { ok: false, reason: `malformed PAYMENT-SIGNATURE: ${(err as Error).message}` };
    }
    const reqs = await this.requirements(fee);
    const match = this.server.findMatchingRequirements(reqs, payload);
    if (!match) return { ok: false, reason: "payment does not match the posted triage fee" };
    const verified = await this.server.verifyPayment(payload, match);
    if (!verified.isValid) return { ok: false, reason: verified.invalidMessage ?? verified.invalidReason ?? "payment invalid" };
    if (allowedPayers?.length && !allowedPayers.includes(verified.payer ?? "")) {
      return { ok: false, reason: `payment must come from the badge owner account; got ${verified.payer ?? "unknown"}` };
    }
    const settlement = await this.server.settlePayment(payload, match);
    if (!settlement.success) return { ok: false, reason: settlement.errorMessage ?? settlement.errorReason ?? "settlement failed" };
    return { ok: true, settlement, header: encodePaymentResponseHeader(settlement), payload };
  }
}

import { readFileSync } from "node:fs";
import {
  AccountAddress,
  buildAccountSigner,
  buildBasicAccountSigner,
  Cbor,
  CborAccountAddress,
  CcdAmount,
  ContractAddress,
  Energy,
  isRejectTransaction,
  Parameter,
  parseWallet,
  ReceiveName,
  TokenAmount,
  TokenId,
  TokenOperationType,
  TransactionExpiry,
  TransactionHash,
  type AccountSigner,
} from "@concordium/web-sdk";
import { ConcordiumGRPCNodeClient, credentials } from "@concordium/web-sdk/nodejs";
import { Transaction } from "@concordium/web-sdk/transactions";
import { config, required, explorerTx } from "../config.js";
import type { BuildResult } from "../registry/client.js";

export interface CcdSigner {
  address: AccountAddress.Type;
  base58: string;
  signer: AccountSigner;
  /** Raw hex key, only when loaded from a hex env var (needed by the x402 facilitator signer). */
  privateKeyHex?: string;
}

// ${ROLE}_WALLET_EXPORT_PATH, or ${ROLE}_CCD_ADDRESS + ${ROLE}_CCD_KEY (hex Ed25519).
export function loadSigner(role: string): CcdSigner {
  const exportPath = process.env[`${role}_WALLET_EXPORT_PATH`];
  if (exportPath) {
    const wallet = parseWallet(readFileSync(exportPath, "utf8"));
    const base58 = wallet.value.address;
    const key = wallet.value.accountKeys.keys[0]?.keys[0]?.signKey;
    return { address: AccountAddress.fromBase58(base58), base58, signer: buildAccountSigner(wallet), privateKeyHex: key };
  }
  const base58 = required(`${role}_CCD_ADDRESS`);
  const key = required(`${role}_CCD_KEY`);
  return { address: AccountAddress.fromBase58(base58), base58, signer: buildBasicAccountSigner(key), privateKeyHex: key };
}

let client: ConcordiumGRPCNodeClient | undefined;
export function grpc(): ConcordiumGRPCNodeClient {
  if (!client) {
    const creds = config.grpc.useTls ? credentials.createSsl() : credentials.createInsecure();
    client = new ConcordiumGRPCNodeClient(config.grpc.host, config.grpc.port, creds);
  }
  return client;
}

export interface TxOutcome {
  hash: string;
  url: string;
  success: boolean;
  rejectReason?: unknown;
}

function expiry(secondsFromNow = 300) {
  return TransactionExpiry.fromEpochSeconds(Math.floor(Date.now() / 1000) + secondsFromNow);
}

/** Signs (optionally sponsors), submits and waits for finalization. */
type AnyBuilder = ReturnType<typeof Transaction.transfer>;

async function signSubmit(
  builder: ReturnType<typeof Transaction.transfer> | ReturnType<typeof Transaction.updateContract> | ReturnType<typeof Transaction.tokenUpdate>,
  from: CcdSigner,
  sponsor?: CcdSigner,
): Promise<TxOutcome> {
  const { nonce } = await grpc().getNextAccountNonce(from.address);
  // The three builder types share the same fluent API; the union just isn't callable in TS.
  const configured = (builder as unknown as AnyBuilder).addMetadata({ sender: from.address, nonce, expiry: expiry() });
  let signable;
  if (sponsor) {
    const tx = configured.addSponsor(sponsor.address).build();
    const senderSigned = await Transaction.sign(tx, from.signer);
    signable = await Transaction.sponsor(senderSigned as Parameters<typeof Transaction.sponsor>[0], sponsor.signer);
  } else {
    signable = await Transaction.sign(configured.build(), from.signer);
  }
  const finalized = Transaction.finalize(signable);
  const hash = await grpc().sendTransaction(finalized);
  const summary = await grpc().waitForTransactionFinalization(hash, 120_000);
  const hex = TransactionHash.toHexString(hash);
  if (!summary.summary) throw new Error(`no summary for finalized transaction ${TransactionHash.toHexString(hash)}`);
  const reject = isRejectTransaction(summary.summary);
  return {
    hash: hex,
    url: explorerTx(hex),
    success: !reject,
    rejectReason: reject ? (summary.summary as { rejectReason?: unknown }).rejectReason : undefined,
  };
}

/** Submits a sign-ready contract update produced by a registry `build_*` tool. */
export function submitBuild(build: BuildResult, from: CcdSigner, sponsor?: CcdSigner): Promise<TxOutcome> {
  if (build.sender && build.sender !== from.base58) {
    throw new Error(`build payload is for sender ${build.sender}, not ${from.base58}`);
  }
  const tx = Transaction.updateContract(
    {
      amount: CcdAmount.zero(),
      address: ContractAddress.create(build.contract_address.index, build.contract_address.subindex),
      receiveName: ReceiveName.fromString(build.receive_name),
      message: Parameter.fromHexString(build.parameter_hex),
    },
    Energy.create(BigInt(build.suggested_energy)),
  );
  return signSubmit(tx, from, sponsor);
}

// CCD or a PLT (asset = token id), optionally sponsored; used for merge refunds.
export async function transfer(
  from: CcdSigner,
  to: string,
  amountAtomic: string,
  asset: string,
  sponsor?: CcdSigner,
): Promise<TxOutcome> {
  if (!asset || asset.toUpperCase() === "CCD") {
    const tx = Transaction.transfer({ toAddress: AccountAddress.fromBase58(to), amount: CcdAmount.fromMicroCcd(BigInt(amountAtomic)) });
    return signSubmit(tx, from, sponsor);
  }
  const tokenId = TokenId.fromString(asset);
  const info = await grpc().getTokenInfo(tokenId);
  const ops = [
    {
      [TokenOperationType.Transfer]: {
        amount: TokenAmount.create(BigInt(amountAtomic), info.state.decimals),
        recipient: CborAccountAddress.fromAccountAddress(AccountAddress.fromBase58(to)),
        memo: undefined,
      },
    },
  ];
  const tx = Transaction.tokenUpdate({ tokenId, operations: Cbor.encode(ops) });
  return signSubmit(tx, from, sponsor);
}

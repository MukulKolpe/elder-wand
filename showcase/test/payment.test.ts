import { describe, expect, test } from "bun:test";
import {
  AGENT,
  APPRENTICE,
  BASE_SEPOLIA_USDC,
  decodeWandSignature,
  type WandName,
  wandMessageDigest,
} from "@elder-wand/prover";
import type { FacilitatorClient } from "@x402/core/server";
import type { PaymentPayload, PaymentRequirements } from "@x402/core/types";
import { decodePaymentResponseHeader } from "@x402/fetch";
import { type Address, type Hex, hashTypedData, keccak256, recoverAddress, toHex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { baseSepolia } from "viem/chains";
import { createApp, NETWORK } from "../src/server";
import { payingFetch } from "../src/wand";

const payTo: Address = "0x000000000000000000000000000000000000bEEF";
const master = privateKeyToAccount(keccak256(toHex("elder-wand showcase master")));
const evidence: Hex = "0xe71dece0";
const settledTx: Hex = `0x${"ab".repeat(32)}`;

type Authorization = {
  from: Address;
  to: Address;
  value: string;
  validAfter: string;
  validBefore: string;
  nonce: Hex;
};

/** What the wallet's `isValidSignature` checks, done off chain: who signed, and over what. */
async function signedByMaster(
  payload: PaymentPayload,
  requirements: PaymentRequirements,
  wallet: Address,
) {
  const { authorization, signature } = payload.payload as {
    authorization: Authorization;
    signature: Hex;
  };
  const transfer = hashTypedData({
    domain: {
      name: "USDC",
      version: "2",
      chainId: baseSepolia.id,
      verifyingContract: BASE_SEPOLIA_USDC,
    },
    types: {
      TransferWithAuthorization: [
        { name: "from", type: "address" },
        { name: "to", type: "address" },
        { name: "value", type: "uint256" },
        { name: "validAfter", type: "uint256" },
        { name: "validBefore", type: "uint256" },
        { name: "nonce", type: "bytes32" },
      ],
    },
    primaryType: "TransferWithAuthorization",
    message: {
      ...authorization,
      value: BigInt(authorization.value),
      validAfter: BigInt(authorization.validAfter),
      validBefore: BigInt(authorization.validBefore),
    },
  });
  const parts = decodeWandSignature(signature);
  const signer = await recoverAddress({
    hash: wandMessageDigest(baseSepolia.id, wallet, transfer),
    signature: parts.ecdsa,
  });
  return (
    authorization.from === wallet &&
    authorization.to === requirements.payTo &&
    parts.master === master.address &&
    signer === master.address &&
    parts.evidence === evidence
  );
}

/** A facilitator that checks the wand signature itself and pretends to settle. */
function stubFacilitator(options: { wandObeys: boolean; wallet?: Address }) {
  const wallet = options.wallet ?? AGENT.wallet;
  const calls = { verify: 0, settle: 0 };
  const facilitator: FacilitatorClient = {
    async getSupported() {
      return {
        kinds: [{ x402Version: 2, scheme: "exact", network: NETWORK }],
        extensions: [],
        signers: {},
      };
    },
    async verify(payload, requirements) {
      calls.verify++;
      const isValid = options.wandObeys && (await signedByMaster(payload, requirements, wallet));
      return isValid
        ? { isValid, payer: wallet }
        : { isValid, invalidReason: "invalid_exact_evm_payload_signature", payer: wallet };
    },
    async settle() {
      calls.settle++;
      return { success: true, transaction: settledTx, network: NETWORK, payer: wallet };
    },
  };
  return { facilitator, calls };
}

function payingFetchAgainst(app: ReturnType<typeof createApp>, name: WandName = AGENT) {
  const viaApp = ((input: Request | string | URL, init?: RequestInit) =>
    app.request(input, init)) as typeof fetch;
  return payingFetch(name, master, async () => evidence, viaApp);
}

describe("the spell API", () => {
  test("asks for 0.01 USDC on Base Sepolia", async () => {
    const app = createApp({ payTo, facilitator: stubFacilitator({ wandObeys: true }).facilitator });
    const response = await app.request("/spell");
    expect(response.status).toBe(402);

    const required = JSON.parse(atob(response.headers.get("PAYMENT-REQUIRED") ?? ""));
    expect(required.accepts[0]).toMatchObject({
      scheme: "exact",
      network: NETWORK,
      amount: "10000",
      asset: BASE_SEPOLIA_USDC,
      payTo,
      extra: { name: "USDC", version: "2" },
    });
  });

  test.each([AGENT, APPRENTICE].map((name) => [name.name, name] as const))(
    "serves a spell once %s's wallet pays",
    async (_, name: WandName) => {
      const { facilitator, calls } = stubFacilitator({ wandObeys: true, wallet: name.wallet });
      const response = await payingFetchAgainst(
        createApp({ payTo, facilitator }),
        name,
      )("http://localhost/spell");

      expect(response.status).toBe(200);
      const body = (await response.json()) as { spell: string };
      expect(body.spell).toBeString();
      const settled = decodePaymentResponseHeader(response.headers.get("PAYMENT-RESPONSE") ?? "");
      expect(settled.transaction).toBe(settledTx);
      expect(settled.payer).toBe(name.wallet);
      expect(calls).toEqual({ verify: 1, settle: 1 });
    },
  );

  test("serves nothing and settles nothing when the wand won't obey", async () => {
    const { facilitator, calls } = stubFacilitator({ wandObeys: false });
    const response = await payingFetchAgainst(createApp({ payTo, facilitator }))(
      "http://localhost/spell",
    );

    expect(response.status).toBe(402);
    expect(calls).toEqual({ verify: 1, settle: 0 });
  });
});

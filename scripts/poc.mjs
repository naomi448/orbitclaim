// OrbitClaim proof of concept — Stellar TESTNET only, throwaway accounts.
//
// Flow proven end-to-end on-chain:
//   1. Sender creates a claimable balance (5 XLM) for the recipient,
//      claimable by the recipient before expiry, reclaimable by the
//      sender after expiry.
//   2. Recipient claims it.
//   3. Sender creates a second balance (3 XLM) with a short expiry,
//      waits for the predicate to lapse, and reclaims it.
//
// Secret keys of the throwaway accounts are written to .keys.local.json
// (gitignored). Results (public keys, tx hashes, balance IDs) go to
// poc-results.json. No real funds, no mainnet, nobody's real wallet.

import { writeFileSync, chmodSync } from "node:fs";
import * as StellarSdk from "@stellar/stellar-sdk";
import {
  fundWithFriendbot,
  nativeBalance,
  createOrbitClaim,
  claimOrbitClaim,
  explorerTxUrl,
  explorerAccountUrl,
} from "../src/stellar.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nowEpoch = () => Math.floor(Date.now() / 1000);

async function main() {
  const sender = StellarSdk.Keypair.random();
  const recipient = StellarSdk.Keypair.random();

  writeFileSync(
    new URL("../.keys.local.json", import.meta.url),
    JSON.stringify(
      {
        warning: "Throwaway TESTNET keys. Never commit. No real funds.",
        sender: { publicKey: sender.publicKey(), secret: sender.secret() },
        recipient: {
          publicKey: recipient.publicKey(),
          secret: recipient.secret(),
        },
      },
      null,
      2,
    ),
  );
  chmodSync(new URL("../.keys.local.json", import.meta.url), 0o600);

  console.log("Sender   :", sender.publicKey());
  console.log("Recipient:", recipient.publicKey());

  console.log("\nFunding both accounts via Friendbot (testnet)...");
  await fundWithFriendbot(sender.publicKey());
  await fundWithFriendbot(recipient.publicKey());
  console.log("Sender balance   :", await nativeBalance(sender.publicKey()), "XLM");
  console.log("Recipient balance:", await nativeBalance(recipient.publicKey()), "XLM");

  const results = {
    network: "testnet",
    runAt: new Date().toISOString(),
    sender: sender.publicKey(),
    recipient: recipient.publicKey(),
    steps: {},
  };

  // --- Step 1+2: create, then recipient claims -------------------------
  const claimExpiry = nowEpoch() + 3600; // recipient has 1 hour
  console.log(`\n[1] Creating claimable balance: 5 XLM, expiry ${new Date(claimExpiry * 1000).toISOString()}`);
  const created = await createOrbitClaim({
    senderKeypair: sender,
    recipient: recipient.publicKey(),
    amount: "5",
    expiryEpoch: claimExpiry,
  });
  console.log("    tx:", created.hash);
  console.log("    balanceId:", created.balanceId);
  results.steps.createForClaim = {
    amountXlm: "5",
    expiryEpoch: claimExpiry,
    txHash: created.hash,
    balanceId: created.balanceId,
    explorer: explorerTxUrl(created.hash),
  };

  console.log("[2] Recipient claims the balance...");
  const claimed = await claimOrbitClaim({
    claimantKeypair: recipient,
    balanceId: created.balanceId,
  });
  console.log("    tx:", claimed.hash);
  console.log("    recipient balance now:", await nativeBalance(recipient.publicKey()), "XLM");
  results.steps.recipientClaim = {
    txHash: claimed.hash,
    explorer: explorerTxUrl(claimed.hash),
  };

  // --- Step 3: short expiry, sender reclaims after it lapses ----------
  const reclaimExpiry = nowEpoch() + 75; // lapses in ~75 seconds
  console.log(`\n[3] Creating claimable balance: 3 XLM, short expiry ${new Date(reclaimExpiry * 1000).toISOString()}`);
  const created2 = await createOrbitClaim({
    senderKeypair: sender,
    recipient: recipient.publicKey(),
    amount: "3",
    expiryEpoch: reclaimExpiry,
  });
  console.log("    tx:", created2.hash);
  console.log("    balanceId:", created2.balanceId);
  results.steps.createForReclaim = {
    amountXlm: "3",
    expiryEpoch: reclaimExpiry,
    txHash: created2.hash,
    balanceId: created2.balanceId,
    explorer: explorerTxUrl(created2.hash),
  };

  const waitMs = (reclaimExpiry - nowEpoch() + 15) * 1000;
  console.log(`    Waiting ${Math.round(waitMs / 1000)}s for the expiry predicate to lapse...`);
  await sleep(waitMs);

  console.log("    Sender reclaims the expired balance...");
  const reclaimed = await claimOrbitClaim({
    claimantKeypair: sender,
    balanceId: created2.balanceId,
  });
  console.log("    tx:", reclaimed.hash);
  console.log("    sender balance now:", await nativeBalance(sender.publicKey()), "XLM");
  results.steps.senderReclaim = {
    txHash: reclaimed.hash,
    explorer: explorerTxUrl(reclaimed.hash),
  };

  results.accounts = {
    sender: explorerAccountUrl(sender.publicKey()),
    recipient: explorerAccountUrl(recipient.publicKey()),
  };

  writeFileSync(
    new URL("../poc-results.json", import.meta.url),
    JSON.stringify(results, null, 2) + "\n",
  );
  console.log("\nAll steps executed on testnet. Results written to poc-results.json");
}

main().catch((err) => {
  console.error("\nPoC FAILED:", err?.message ?? err);
  const codes = err?.response?.data?.extras?.result_codes;
  if (codes) console.error("Result codes:", JSON.stringify(codes));
  process.exit(1);
});

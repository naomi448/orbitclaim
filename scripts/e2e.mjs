// End-to-end test of the OrbitClaim app logic (src/stellar.js — the exact
// module bundled into the web UI) against Stellar testnet.
// Throwaway Friendbot accounts only; no real wallet, no mainnet.
// Writes public evidence to app-e2e-results.json (never secret keys).
import { writeFileSync } from "node:fs";
import {
  StellarSdk,
  createOrbitClaim,
  claimOrbitClaim,
  getClaimableBalance,
  listClaimableBalances,
  fundWithFriendbot,
  nativeBalance,
  explorerTxUrl,
} from "../src/stellar.js";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = { ranAt: new Date().toISOString(), network: "stellar-testnet", steps: [] };
function record(step, data) {
  results.steps.push({ step, ...data });
  console.log(step, JSON.stringify(data));
}

const sender = StellarSdk.Keypair.random();
const recipient = StellarSdk.Keypair.random();
await fundWithFriendbot(sender.publicKey());
await fundWithFriendbot(recipient.publicKey());
await sleep(3000);
record("funded", { sender: sender.publicKey(), recipient: recipient.publicKey(),
  senderBalance: await nativeBalance(sender.publicKey()) });

// 1) create -> Horizon read (claim page data) -> recipient claims
const expiry1 = Math.floor(Date.now() / 1000) + 3600;
const c1 = await createOrbitClaim({
  senderKeypair: sender, recipient: recipient.publicKey(),
  amount: "7", expiryEpoch: expiry1, memo: "OrbitClaim e2e",
});
record("create-claimable", { ...c1, explorer: explorerTxUrl(c1.hash) });

const read1 = await getClaimableBalance(c1.balanceId);
if (!read1 || read1.recipient !== recipient.publicKey() || read1.sender !== sender.publicKey()
    || read1.expiryEpoch !== expiry1 || Number(read1.amount) !== 7)
  throw new Error(`Horizon read mismatch: ${JSON.stringify(read1)}`);
record("horizon-read-ok", { amount: read1.amount, asset: read1.asset, expiryEpoch: read1.expiryEpoch });

const listed = await listClaimableBalances(recipient.publicKey());
if (!listed.some((b) => b.id === c1.balanceId)) throw new Error("balance not in claimant list");
record("claimant-list-ok", { count: listed.length });

const before = Number(await nativeBalance(recipient.publicKey()));
const claim1 = await claimOrbitClaim({ claimantKeypair: recipient, balanceId: c1.balanceId });
const after = Number(await nativeBalance(recipient.publicKey()));
record("recipient-claims", { ...claim1, explorer: explorerTxUrl(claim1.hash),
  recipientBalanceBefore: before, recipientBalanceAfter: after });
if (after - before < 6.99) throw new Error("recipient balance did not increase by ~7 XLM");
if ((await getClaimableBalance(c1.balanceId)) !== null) throw new Error("balance still exists after claim");
record("settled-after-claim", {});

// 2) create with short expiry -> wait -> sender reclaims
const expiry2 = Math.floor(Date.now() / 1000) + 75;
const c2 = await createOrbitClaim({
  senderKeypair: sender, recipient: recipient.publicKey(),
  amount: "4", expiryEpoch: expiry2, memo: "OrbitClaim e2e reclaim",
});
record("create-short-expiry", { ...c2, explorer: explorerTxUrl(c2.hash), expiryEpoch: expiry2 });

const waitMs = expiry2 * 1000 - Date.now() + 20_000; // ledger-clock margin
console.log(`waiting ${Math.round(waitMs / 1000)}s for expiry to lapse…`);
await sleep(waitMs);

const reclaim = await claimOrbitClaim({ claimantKeypair: sender, balanceId: c2.balanceId });
record("sender-reclaims", { ...reclaim, explorer: explorerTxUrl(reclaim.hash),
  senderBalanceAfter: await nativeBalance(sender.publicKey()) });
if ((await getClaimableBalance(c2.balanceId)) !== null) throw new Error("balance still exists after reclaim");
record("settled-after-reclaim", {});

writeFileSync(new URL("../app-e2e-results.json", import.meta.url),
  JSON.stringify(results, null, 2) + "\n");
console.log("E2E OK — evidence written to app-e2e-results.json");

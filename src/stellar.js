import * as StellarSdk from "@stellar/stellar-sdk";

// OrbitClaim core: Stellar claimable balances with an expiry predicate.
// Browser- and Node-compatible (no process.env / Buffer), testnet only.
//
// A payment is created as a claimable balance with two claimants:
//   - the recipient, who may claim BEFORE `expiryEpoch` (unix seconds), and
//   - the sender, who may claim (reclaim) only AFTER `expiryEpoch`.
// The funds sit on-ledger in between, so the recipient does not need an
// account, a trustline, or to be online at send time. No smart contract.

export const HORIZON_URL = "https://horizon-testnet.stellar.org";
export const RPC_URL = "https://soroban-testnet.stellar.org";
export const NETWORK_PASSPHRASE = StellarSdk.Networks.TESTNET;

export const server = new StellarSdk.Horizon.Server(HORIZON_URL);

export function explorerTxUrl(hash) {
  return `https://stellar.expert/explorer/testnet/tx/${hash}`;
}
export function explorerAccountUrl(publicKey) {
  return `https://stellar.expert/explorer/testnet/account/${publicKey}`;
}

export function isValidPublicKey(key) {
  return typeof key === "string" && StellarSdk.StrKey.isValidEd25519PublicKey(key.trim());
}

function bytesToHex(bytes) {
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Fund a fresh testnet account via Friendbot. Testnet only. */
export async function fundWithFriendbot(publicKey) {
  const res = await fetch(
    `https://friendbot.stellar.org?addr=${encodeURIComponent(publicKey)}`,
  );
  if (!res.ok) {
    throw new Error(
      `Friendbot could not fund the demo account (HTTP ${res.status}). It is rate-limited sometimes — wait a minute and try again.`,
    );
  }
  return res.json();
}

export async function nativeBalance(publicKey) {
  const account = await server.loadAccount(publicKey);
  const line = account.balances.find((b) => b.asset_type === "native");
  return line ? line.balance : "0";
}

export async function accountExists(publicKey) {
  try {
    await server.loadAccount(publicKey);
    return true;
  } catch {
    return false;
  }
}

/**
 * Create a claimable balance of `amount` XLM that `recipient` can claim
 * before `expiryEpoch`, after which `senderKeypair` can reclaim it.
 * `memo` is an optional short text memo (max 28 bytes) stored on-ledger.
 * Returns { hash, balanceId }.
 */
export async function createOrbitClaim({
  senderKeypair,
  recipient,
  amount,
  expiryEpoch,
  memo,
}) {
  const senderAccount = await server.loadAccount(senderKeypair.publicKey());
  const claimants = [
    new StellarSdk.Claimant(
      recipient,
      StellarSdk.Claimant.predicateBeforeAbsoluteTime(
        String(Math.floor(expiryEpoch)),
      ),
    ),
    new StellarSdk.Claimant(
      senderKeypair.publicKey(),
      StellarSdk.Claimant.predicateNot(
        StellarSdk.Claimant.predicateBeforeAbsoluteTime(
          String(Math.floor(expiryEpoch)),
        ),
      ),
    ),
  ];

  const builder = new StellarSdk.TransactionBuilder(senderAccount, {
    fee: StellarSdk.BASE_FEE,
    networkPassphrase: NETWORK_PASSPHRASE,
  }).addOperation(
    StellarSdk.Operation.createClaimableBalance({
      asset: StellarSdk.Asset.native(),
      amount: String(amount),
      claimants,
    }),
  );
  if (memo) builder.addMemo(StellarSdk.Memo.text(String(memo).slice(0, 28)));
  const tx = builder.setTimeout(180).build();
  tx.sign(senderKeypair);

  const result = await submitTx(tx);
  return { hash: result.hash, balanceId: balanceIdFromResult(result) };
}

/** Claim (or reclaim) a claimable balance with the claimant's keypair. */
export async function claimOrbitClaim({ claimantKeypair, balanceId }) {
  const account = await server.loadAccount(claimantKeypair.publicKey());
  const tx = new StellarSdk.TransactionBuilder(account, {
    fee: StellarSdk.BASE_FEE,
    networkPassphrase: NETWORK_PASSPHRASE,
  })
    .addOperation(StellarSdk.Operation.claimClaimableBalance({ balanceId }))
    .setTimeout(180)
    .build();
  tx.sign(claimantKeypair);
  const result = await submitTx(tx);
  return { hash: result.hash };
}

/**
 * Read one claimable balance from Horizon and normalize it:
 * { id, amount, asset, sponsor, recipient, sender, expiryEpoch, raw }
 * Returns null when the balance no longer exists (claimed/reclaimed).
 */
export async function getClaimableBalance(balanceId) {
  const res = await fetch(
    `${HORIZON_URL}/claimable_balances/${encodeURIComponent(balanceId)}`,
  );
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`Horizon read failed (HTTP ${res.status})`);
  return normalizeBalance(await res.json());
}

/** List claimable balances where `publicKey` is a claimant. */
export async function listClaimableBalances(publicKey) {
  const res = await fetch(
    `${HORIZON_URL}/claimable_balances?claimant=${encodeURIComponent(publicKey)}&limit=50&order=desc`,
  );
  if (!res.ok) throw new Error(`Horizon read failed (HTTP ${res.status})`);
  const body = await res.json();
  return (body._embedded?.records ?? []).map(normalizeBalance);
}

export function normalizeBalance(record) {
  let recipient = null;
  let sender = record.sponsor ?? null;
  let expiryEpoch = null;
  for (const claimant of record.claimants ?? []) {
    // Horizon predicate shape (verified live 2026-12-16):
    //   recipient: { abs_before: ISO, abs_before_epoch: "1797388987" }
    //   sender:    { not: { abs_before: ISO, abs_before_epoch: "..." } }
    const pred = claimant.predicate ?? {};
    const epochOf = (p) =>
      p?.abs_before_epoch ? Number(p.abs_before_epoch)
      : p?.abs_before ? Math.floor(Date.parse(p.abs_before) / 1000)
      : null;
    if (epochOf(pred) !== null) {
      recipient = claimant.destination;
      expiryEpoch = epochOf(pred);
    } else if (epochOf(pred.not) !== null) {
      sender = claimant.destination;
      expiryEpoch = epochOf(pred.not);
    }
  }
  return {
    id: record.id,
    amount: record.amount,
    asset: record.asset === "native" ? "XLM" : record.asset,
    sponsor: record.sponsor ?? null,
    recipient,
    sender,
    expiryEpoch,
    lastModifiedLedger: record.last_modified_ledger,
    raw: record,
  };
}

async function rpc(method, params) {
  const res = await fetch(RPC_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    signal: AbortSignal.timeout(30_000),
  });
  const body = await res.json();
  if (body.error) throw new Error(`RPC ${method}: ${JSON.stringify(body.error)}`);
  return body.result;
}

/**
 * Submit a signed transaction via the Stellar RPC `sendTransaction`
 * (works for classic operations too) and poll `getTransaction` until it
 * lands. Observed 2026-12-11: Horizon testnet POST /transactions hangs
 * >90s from this network while RPC answers in <1s; Horizon reads are fine.
 * Returns { hash, result_xdr } in Horizon's shape.
 */
export async function submitTx(tx) {
  const hash = bytesToHex(tx.hash());
  const sent = await rpc("sendTransaction", {
    transaction: tx.toEnvelope().toXDR("base64"),
  });
  if (sent.status === "ERROR") {
    throw new Error(
      `The network rejected this transaction (${sent.errorResultXdr ?? "unknown error"}). Nothing was sent — check the amount/address and try again.`,
    );
  }
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    const got = await rpc("getTransaction", { hash }).catch(() => null);
    if (got?.status === "SUCCESS") {
      return { hash, result_xdr: got.resultXdr };
    }
    if (got?.status === "FAILED") {
      throw new Error(
        `Transaction ${hash} failed on-ledger. This usually means the claim window had already closed or the balance was already claimed.`,
      );
    }
  }
  throw new Error(`Transaction ${hash} not confirmed after 120s of polling`);
}

/** Extract the claimable balance ID from a submitted transaction result. */
export function balanceIdFromResult(result) {
  // stellar-sdk v17 XDR objects expose plain properties + toJSON();
  // the createClaimableBalance success value is the StrKey-encoded
  // balance ID ("B..."). Horizon/claim operations use the hex form.
  const txResult = StellarSdk.xdr.TransactionResult.fromXDR(
    result.result_xdr,
    "base64",
  );
  const opResults = txResult.toJSON()?.result?.tx_success ?? [];
  for (const op of opResults) {
    const encoded = op?.op_inner?.create_claimable_balance?.success;
    if (encoded) {
      // StrKey decodes to 1 type byte + 32-byte hash; the hex form used
      // by Horizon and Operation.claimClaimableBalance is the 4-byte
      // ClaimableBalanceID type prefix + hash (72 hex chars).
      const decoded = bytesToHex(StellarSdk.StrKey.decodeClaimableBalance(encoded));
      return "000000" + decoded;
    }
  }
  throw new Error("createClaimableBalance result not found in tx result");
}

export { StellarSdk };

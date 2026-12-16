# OrbitClaim

**Send now. They claim when ready. You reclaim if they don't.**

OrbitClaim is a payment-link / QR app built on Stellar **claimable balances** —
a native Stellar feature with no clean equivalent on account-model chains like
Ethereum. A sender locks XLM into a claimable balance that:

- the **recipient** can claim any time **before an expiry** the sender sets, and
- the **sender** can reclaim **after** that expiry if it was never claimed.

The funds sit on-ledger in between. The recipient does not need to be online,
have a funded account ready, or set up a trustline at the moment of sending —
they claim when they are ready, from a link or QR code. No smart contract,
no custodian, no escrow service: the claim predicates are enforced by the
Stellar protocol itself.

**Live demo (Stellar testnet):** https://naomi448.github.io/orbitclaim/  
**Source:** https://github.com/naomi448/orbitclaim

![OrbitClaim landing page](screenshots/landing.png)

## The problem

Paying someone in crypto usually fails at the last mile: the recipient has no
wallet yet, their account is unfunded, they miss the message, or the sender
fat-fingers a deadline and the money is simply gone. Claimable balances solve
exactly this — payment becomes an offer with an expiry, not a one-shot throw —
but almost no consumer-facing tool exposes them as a simple link/QR flow.
OrbitClaim is that tool. It fits freelancers and small merchants paying people
who are not crypto-ready yet, gift/airdrop links that cannot be lost to a
missed message, and "pay when ready" flows in remittance-heavy regions.

## How it works

1. **Create** — the sender picks an amount, a recipient address, an expiry
   (10 min / 1 h / 1 day / 7 days / custom) and an optional note. OrbitClaim
   builds one `createClaimableBalance` operation with two claimants:
   - recipient, predicate `beforeAbsoluteTime(expiry)`;
   - sender, predicate `not(beforeAbsoluteTime(expiry))`.
2. **Share** — the sender gets a payment link + QR code carrying the
   claimable balance ID. Send it over chat, email, print it.
3. **Claim** — the recipient opens the link. The page re-reads the balance
   live from Horizon (amount, parties, countdown come from the ledger, not
   from trusting the URL) and one `claimClaimableBalance` operation moves the
   funds. Before expiry, only the recipient can do this.
4. **Reclaim** — if the expiry passes unclaimed, only the sender can claim it
   back. No support ticket, no lost funds.
5. **My claims** — everything created in this browser plus anything on-ledger
   where your demo account is a claimant, with live state badges
   (claimable / expired-reclaimable / settled).

**Demo mode:** judges can run the whole flow in one click. The app creates a
throwaway testnet account in the browser, funds it via Friendbot, and can
generate a demo recipient so create → claim works end-to-end with no wallet
install. Demo secret keys live only in the browser's localStorage and hold no
real funds. **This demo is Stellar testnet only** — the same flow works on
mainnet with real XLM or any Stellar asset (e.g. USDC via anchors).

## Status

✅ Working web app (create / claim / reclaim / my-claims), built for
Stellar Hacks: Full Orbit (DoraHacks). On-chain core proven on testnet
2026-12-11; full app logic re-proven end-to-end 2026-12-16 (below).
Not yet deployed to a public URL; testnet only, no real funds anywhere.

## Testnet proof

### App end-to-end run, 2026-12-16

Executed through `src/stellar.js` — the exact module bundled into the web UI —
with throwaway Friendbot accounts. Machine-readable record:
[`app-e2e-results.json`](./app-e2e-results.json). Reproduce with `npm run e2e`.

| Step | Tx hash |
| --- | --- |
| Create claimable balance, 7 XLM, 1 h expiry | [`9c736371…80ec`](https://stellar.expert/explorer/testnet/tx/9c7363719dfd67ecea42c9f19c0b0a58cc76cef3a31bd7229856c73bdea980ec) |
| Recipient claims it (10,000 → 10,006.99999 XLM) | [`5825109e…f1ed`](https://stellar.expert/explorer/testnet/tx/5825109eae273e939d2be6a716ea2d7b313ee514389154b1496423ad19f8f1ed) |
| Create claimable balance, 4 XLM, 75 s expiry | [`4237ce8c…ca03`](https://stellar.expert/explorer/testnet/tx/4237ce8c004003470f0d80b66dd67fd6b7e628fa03ffd240882675f9f9ffca03) |
| Sender reclaims after expiry | [`c4c12060…670c`](https://stellar.expert/explorer/testnet/tx/c4c12060a9bb88a2c5721d859ca0c52bc28f559ea5e45eeb6fd0ad7bccbb670c) |

The run also verifies the Horizon read path the claim page uses (amount,
recipient, sender, expiry parsed from claimants) and that each balance is
gone from the ledger after claim/reclaim. Note: the browser-driven UI test
(`scripts/ui-e2e.mjs`) could not reach Stellar endpoints from the sandbox
browser used during development (egress proxy blocks them); the identical
code path was therefore proven via Node, and the UI itself was verified
rendering locally. A public deploy will let anyone re-run the browser flow.

### Original proof of concept, 2026-12-11

| Step | Tx hash |
| --- | --- |
| Create claimable balance, 5 XLM, 1 h expiry | [`83459b7a…e9ee6`](https://stellar.expert/explorer/testnet/tx/83459b7a2e90092eefc1619bdb84477bc4f85c5b436a1248b2eb950b793e9ee6) |
| Recipient claims it | [`a2ed4f2f…79e0`](https://stellar.expert/explorer/testnet/tx/a2ed4f2fde74b0fd57a7c0e5ad7422152cbf78208333f41441ce2095966779e0) |
| Create claimable balance, 3 XLM, ~75 s expiry | [`a06de9a6…f87`](https://stellar.expert/explorer/testnet/tx/a06de9a677c8db3929ecd18432fd1c5a9562819f790edcb0b57c4fb61fda3f87) |
| Sender reclaims after expiry | [`d5843a06…ae3e`](https://stellar.expert/explorer/testnet/tx/d5843a064022b1633eb9afd2b604782f6ad2eac1d9645ce48c3ade29daa4ae3e) |

## Run it

Requires Node.js ≥ 20.

```bash
npm install
npm run dev        # local dev server
npm run build      # static build into dist/ (deploy anywhere static)
npm run preview    # preview the production build
npm run e2e        # on-chain end-to-end test vs Stellar testnet (~2.5 min)
npm run poc        # original 2026-12-11 proof of concept
```

All scripts generate their own throwaway testnet accounts via Friendbot and
never touch a real wallet. Secret keys from the PoC go to `.keys.local.json`,
which is gitignored — never commit a secret key.

## Tech / architecture

- Vanilla JS + [Vite](https://vite.dev) static app, no backend, no database,
  no custody; hash-routed claim links (`#/claim/<balanceId>`) so it deploys
  to any static host or subpath
- [`@stellar/stellar-sdk`](https://www.npmjs.com/package/@stellar/stellar-sdk)
  v17 in the browser; core logic in [`src/stellar.js`](./src/stellar.js),
  UI in [`src/app.js`](./src/app.js)
- Horizon testnet for reads; Stellar RPC `sendTransaction` + polling for
  submission (observed 2026-12-11: Horizon testnet POST `/transactions`
  hangs from our network while RPC answers in <1 s — documented in code)
- Client-side QR generation ([`qrcode`](https://www.npmjs.com/package/qrcode))

## Disclosure

Built during the Stellar Hacks: Full Orbit hackathon period by a solo builder
with the help of AI coding tools (Muse), as permitted by the hackathon
rules. No prior project was reused. All on-chain activity is testnet-only
with throwaway accounts.

# OrbitClaim — build plan (window: 23–29 Dec 2026)

Deadline: BUIDL submission 30 Dec 2026 03:00 WIB. Foundation + on-chain PoC
done 11 Dec (see README / poc-results.json). The 23–29 Dec window is for the
product surface only — no new protocol risk.

## Architecture (UI payment link / QR)

Single-page web app, static hosting (no backend, no database, no custody):

- **Stack:** Vite + vanilla JS (or Preact if state gets hairy) +
  `@stellar/stellar-sdk` in the browser. QR via a small client-side QR lib.
  Deploy as static files (Cloudflare Pages / Vercel). All state that matters
  lives on-ledger; the link itself carries the claimable balance ID.
- **Link format:** `https://<host>/claim/<balanceId>` (+ optional query for
  amount/asset/expiry display hints). The claim page re-reads the balance
  from Horizon (`/claimable_balances/<id>`) so displayed amount, claimants,
  and predicate come from the ledger, not from trusting the URL.
- **Signing:** Freighter wallet if available; fallback "demo mode" that
  generates a Friendbot-funded throwaway testnet account in-browser so judges
  can run the whole flow in one click without installing anything. Demo-mode
  keys stay in memory/localStorage, clearly labelled testnet-only.
- **Reads:** Horizon testnet. **Submission:** Stellar RPC `sendTransaction`
  + `getTransaction` polling (see risks — Horizon POST was unreliable).
- **Pages/views:** Create (amount, recipient, expiry presets 1 h / 1 d / 7 d /
  custom → link + QR + copy button), Claim (balance details, countdown to
  expiry, claim button, status), My claims (list claimable balances where
  the connected/demo account is a claimant, with claim/reclaim actions and
  state badges: claimable / expired-reclaimable / claimed).

## Features

Core (must ship):
1. Create claimable balance (XLM, testnet) with expiry → payment link + QR.
2. Claim page reading live balance state from Horizon, with expiry countdown.
3. Recipient claim + sender reclaim-after-expiry, both signed in-browser.
4. Demo mode: one-click throwaway funded account, full flow without Freighter.
5. Tx links to stellar.expert testnet explorer after every action.
6. README + silent demo video with English captions; BUIDL submitted by 29 Dec.

Optional (only if core is polished):
- Non-native asset support (e.g. testnet USDC) with trustline check/help.
- SEP-7 URI (`web+stellar:pay?...`) alongside the web link/QR.
- Share sheet / copy-for-chat message templates (EN + ID).
- Claim history view from Horizon effects.

Explicitly out of scope: mainnet, real funds, accounts/login, backend,
notifications, Soroban contracts.

## Technical risks found during PoC (11 Dec 2026)

1. **Horizon testnet POST /transactions hangs** (>90 s, tx never landed, twice)
   from this network, while Horizon GETs are fast and Stellar RPC answers in
   <1 s. Mitigation already in `src/stellar.js`: submit via RPC
   `sendTransaction`, poll `getTransaction`. Keep this for the UI; do not
   switch back to `server.submitTransaction` without re-testing.
2. **stellar-sdk v17 XDR API changed**: result objects expose plain
   properties + `toJSON()`, not the old accessor methods
   (`txResult.result()` throws). Balance-ID extraction uses `toJSON()`.
   Pin the SDK version; re-verify on any upgrade.
3. **Balance ID formats differ**: tx result carries a StrKey (`B...`) form;
   Horizon and `Operation.claimClaimableBalance` want the 72-char hex form
   (4-byte type prefix + hash). Conversion is implemented and proven; the UI
   must use the hex form in links.
4. **Predicate time is ledger close time**, not wall clock. Short expiries
   need a safety margin (PoC waited expiry + 15 s). UI countdown should say
   "approximately" and refresh state from Horizon before enabling claim/reclaim.
5. **Friendbot** worked first try for both accounts (10,000 XLM each) but is
   rate-limited in general; demo mode should handle funding failure with a
   clear retry message, and reuse one demo account per browser.
6. **Recipient without a trustline** (non-native assets): claim would fail.
   Another reason XLM-only is core; asset support stays optional with an
   explicit trustline step.

## Schedule sketch

- 23 Dec: Vite scaffold, port `src/stellar.js` to browser, demo-mode account.
- 24 Dec: Create view + link/QR generation.
- 25 Dec: Claim view + countdown + claim/reclaim actions.
- 26 Dec: My-claims list, polish, error states.
- 27 Dec: deploy static, end-to-end test on the deployed URL, README final.
- 28 Dec: demo video (silent + EN captions), BUIDL draft.
- 29 Dec: submit BUIDL (buffer day; deadline 30 Dec 03:00 WIB).

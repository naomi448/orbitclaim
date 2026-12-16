# BUIDL draft — Stellar Hacks: Full Orbit (DoraHacks)

> Draft only. Do not submit until Yan approves the exact text and the public
> repo + live demo URL exist. Fill the bracketed fields at submission time.

**Title:** OrbitClaim — payment links that wait for the recipient

**Tagline:** Send now. They claim when ready. You reclaim if they don't.

**Links**
- Live demo (testnet): https://naomi448.github.io/orbitclaim/
- Source code: https://github.com/naomi448/orbitclaim
- Demo video (silent, English captions): [VIDEO URL]

## Description

Paying someone in crypto usually fails at the last mile: the recipient has no
wallet yet, their account is unfunded, they miss the message — and the money
is simply gone. Stellar already solved this at the protocol level with
**claimable balances**, but almost no consumer-facing tool exposes them as a
simple link/QR flow. OrbitClaim is that tool.

A sender picks an amount, a recipient address, and an expiry. One
`createClaimableBalance` operation locks the funds on-ledger with two
claimants: the recipient, who may claim before the expiry
(`beforeAbsoluteTime`), and the sender, who may reclaim only after it
(`not(beforeAbsoluteTime)`). OrbitClaim returns a payment link and QR code.
The recipient opens the link — which re-reads the balance live from Horizon,
so amount, parties, and countdown come from the ledger, not from trusting the
URL — and claims in one transaction. If the expiry passes unclaimed, only the
sender can take the funds back. No smart contract, no custodian, no escrow
service: the ledger itself decides who may take the money at any moment.

**Why Stellar:** claimable balances with time predicates are native to
Stellar and have no clean equivalent on account-model chains. This is not a
port of an EVM escrow contract; it uses a Stellar-specific primitive for
exactly the job it was designed for, with ~5-second finality and negligible
fees making small payments practical.

**Try it in one click:** the demo runs on Stellar testnet with a throwaway
Friendbot-funded account created in your browser — no wallet install, no real
funds. Create a claim, open the link, claim as the recipient; or set a
10-minute expiry and reclaim as the sender after it lapses.

**Market:** freelancers and small merchants paying (or being paid by) people
who are not crypto-ready yet; gift/airdrop links that cannot be lost to a
missed message; any "pay when ready" flow in remittance-heavy regions. The
same flow works on mainnet with XLM or any Stellar asset (e.g. USDC via
anchors).

## Tech

- Vanilla JS + Vite static web app, no backend, no database, no custody
- `@stellar/stellar-sdk` v17 in the browser; hash-routed claim links carrying
  the claimable balance ID
- Horizon testnet for reads; Stellar RPC `sendTransaction` for submission
  (Horizon POST was unreliable from our network — documented in the repo)
- Client-side QR generation; demo-mode Friendbot accounts in localStorage,
  clearly labelled testnet-only

## On-chain evidence (Stellar testnet)

Core flow proven 2026-12-11 and again through the app's own code on
2026-12-16 (see `app-e2e-results.json` in the repo):

- Create 7 XLM claim: https://stellar.expert/explorer/testnet/tx/9c7363719dfd67ecea42c9f19c0b0a58cc76cef3a31bd7229856c73bdea980ec
- Recipient claims: https://stellar.expert/explorer/testnet/tx/5825109eae273e939d2be6a716ea2d7b313ee514389154b1496423ad19f8f1ed
- Create 4 XLM, 75 s expiry: https://stellar.expert/explorer/testnet/tx/4237ce8c004003470f0d80b66dd67fd6b7e628fa03ffd240882675f9f9ffca03
- Sender reclaims after expiry: https://stellar.expert/explorer/testnet/tx/c4c12060a9bb88a2c5721d859ca0c52bc28f559ea5e45eeb6fd0ad7bccbb670c

## Disclosure

Built during the Stellar Hacks: Full Orbit hackathon period by a solo
builder with the help of AI coding tools (Muse), as permitted by the rules.
All on-chain activity is testnet-only with throwaway accounts. No prior
project was reused; the claimable-balance core and UI were built for this
hackathon.

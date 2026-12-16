# Demo video script — silent + English captions (target 90–120 s)

Format: screen recording of the deployed app (testnet), no voiceover,
burned-in English captions, large readable text. Record at 1080p, browser
zoomed so UI text is legible. Pre-fund nothing by hand — demo mode does it.

| # | Screen / action | Caption (burned in) | ~s |
|---|-----------------|---------------------|----|
| 1 | Landing hero | "Paying someone in crypto fails when they aren't ready to receive." | 6 |
| 2 | Hero tagline | "OrbitClaim: send now. They claim when ready. You reclaim if they don't." | 6 |
| 3 | Create form: amount 25 XLM, click "Demo recipient", expiry 1 hour, note "Thanks for the design work!" | "Create a claim: amount, recipient, expiry. Demo mode funds a throwaway testnet account for you." | 14 |
| 4 | Click "Create payment link", wait for success + QR | "One transaction locks the funds on-ledger as a Stellar claimable balance." | 10 |
| 5 | Show link + QR, click Copy, open claim page | "Share the link or QR anywhere — chat, email, print." | 8 |
| 6 | Claim page: amount, from/for, countdown | "The claim page reads the balance live from the ledger. Only the recipient can claim before expiry." | 12 |
| 7 | Click "Claim now", success + explorer link | "Claimed in one transaction, ~5 seconds. Not even the sender could have taken it early." | 12 |
| 8 | Back to Create: amount 10, expiry 10 minutes (or shorter demo preset), create | "And if they never claim?" | 10 |
| 9 | My claims: pill flips to "expired — reclaimable" (time-lapse / cut) | "After expiry, the window flips: only the sender can reclaim." | 10 |
| 10 | Open claim page, click "Reclaim", success | "Funds back. No support ticket, no lost payment." | 10 |
| 11 | Explorer tx page, then landing | "No smart contract. No custodian. Stellar's claimable balances enforce it. OrbitClaim — testnet demo, link in the BUIDL." | 12 |

Production notes:
- For scene 9, either wait out a short expiry while recording or cut with a
  "10 minutes later" caption — never fake a state the ledger didn't reach.
- Keep the TESTNET badge visible in every scene.
- End card: OrbitClaim + demo URL + repo URL.
- Export MP4 (H.264), upload unlisted, paste link into BUIDL/README.

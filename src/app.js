import "./style.css";
import QRCode from "qrcode";
import {
  StellarSdk,
  createOrbitClaim,
  claimOrbitClaim,
  getClaimableBalance,
  listClaimableBalances,
  fundWithFriendbot,
  nativeBalance,
  accountExists,
  isValidPublicKey,
  explorerTxUrl,
  explorerAccountUrl,
} from "./stellar.js";

// ---------- tiny helpers ----------
const $ = (sel, el = document) => el.querySelector(sel);
const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
const short = (key) => (key ? `${key.slice(0, 6)}…${key.slice(-6)}` : "—");
const fmtAmount = (a) => {
  const n = Number(a);
  return Number.isFinite(n) ? n.toLocaleString("en-US", { maximumFractionDigits: 7 }) : a;
};
const fmtCountdown = (ms) => {
  if (ms <= 0) return "expired";
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600),
    m = Math.floor((s % 3600) / 60), sec = s % 60;
  if (d) return `${d}d ${h}h ${m}m`;
  if (h) return `${h}h ${m}m ${sec}s`;
  if (m) return `${m}m ${sec}s`;
  return `${sec}s`;
};
const store = {
  get(k, fallback = null) {
    try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : fallback; }
    catch { return fallback; }
  },
  set(k, v) { localStorage.setItem(k, JSON.stringify(v)); },
};

// ---------- demo account (testnet throwaway, this browser only) ----------
const DEMO_KEY = "orbitclaim.demo.secret";
const RECORDS_KEY = "orbitclaim.records";

function demoKeypair() {
  const secret = store.get(DEMO_KEY);
  return secret ? StellarSdk.Keypair.fromSecret(secret) : null;
}
async function ensureDemoAccount(onStatus) {
  let kp = demoKeypair();
  if (!kp) {
    kp = StellarSdk.Keypair.random();
    store.set(DEMO_KEY, kp.secret());
  }
  if (!(await accountExists(kp.publicKey()))) {
    onStatus?.("Funding your demo account with Friendbot (free testnet XLM)…");
    await fundWithFriendbot(kp.publicKey());
    for (let i = 0; i < 15 && !(await accountExists(kp.publicKey())); i++)
      await new Promise((r) => setTimeout(r, 2000));
  }
  return kp;
}
function records() { return store.get(RECORDS_KEY, []); }
function saveRecord(rec) {
  const all = records().filter((r) => r.balanceId !== rec.balanceId);
  all.unshift(rec);
  store.set(RECORDS_KEY, all.slice(0, 50));
}
function recordFor(balanceId) { return records().find((r) => r.balanceId === balanceId); }

function claimLink(balanceId, hints = {}) {
  const params = new URLSearchParams();
  if (hints.amount) params.set("amount", hints.amount);
  if (hints.expiryEpoch) params.set("expiry", hints.expiryEpoch);
  if (hints.note) params.set("note", hints.note);
  const qs = params.toString();
  return `${location.origin}${location.pathname}#/claim/${balanceId}${qs ? "?" + qs : ""}`;
}

// ---------- shell ----------
let countdownTimer = null;
function shell(active, inner) {
  clearInterval(countdownTimer);
  const kp = demoKeypair();
  $("#app").innerHTML = `
  <div class="wrap">
    <header>
      <a class="logo" href="#/">
        <svg class="orbit" viewBox="0 0 100 100"><circle cx="50" cy="50" r="18" fill="#7c5cff"/><ellipse cx="50" cy="50" rx="46" ry="16" fill="none" stroke="#22c3aa" stroke-width="6" transform="rotate(-20 50 50)"/></svg>
        OrbitClaim
      </a>
      <span class="badge">⚠ Stellar TESTNET demo — no real money</span>
      <nav>
        <a href="#/" class="${active === "create" ? "active" : ""}">Create</a>
        <a href="#/my" class="${active === "my" ? "active" : ""}">My claims</a>
        <a href="#how" class="${active === "how" ? "active" : ""}">How it works</a>
      </nav>
    </header>
    ${inner}
    <footer>
      OrbitClaim runs on Stellar claimable balances — the expiry is enforced by the
      protocol, not by us. Demo accounts are throwaway testnet accounts created in
      your browser; their secret keys never leave this device and hold no real funds.<br/>
      Built for Stellar Hacks: Full Orbit.
      ${kp ? `<br/>Your demo account: <a class="mono" href="${explorerAccountUrl(kp.publicKey())}" target="_blank" rel="noopener">${short(kp.publicKey())}</a>` : ""}
    </footer>
  </div>`;
}
function setStatus(el, kind, html) {
  el.className = `status show ${kind}`;
  el.innerHTML = html;
}

// ---------- create view ----------
function viewCreate() {
  shell("create", `
  <section class="hero">
    <span class="badge">Payment links on Stellar claimable balances</span>
    <h1>Send now. They claim when ready.<br/><span class="grad">You reclaim if they don't.</span></h1>
    <p>Paying someone usually fails at the last mile: no wallet yet, account not
    funded, message missed — and the money is gone. OrbitClaim turns a payment
    into an offer with an expiry, enforced by the Stellar protocol itself.
    No smart contract, no custodian, no escrow service.</p>
  </section>

  <div class="steps">
    <div class="step"><div class="n">1</div><h3>Create</h3>
      <p>Pick an amount, a recipient, and an expiry. Funds lock on-ledger as a claimable balance.</p></div>
    <div class="step"><div class="n">2</div><h3>Share the link</h3>
      <p>Send the payment link or QR over chat, email — or print it. The recipient needs nothing ready yet.</p></div>
    <div class="step"><div class="n">3</div><h3>Claim or reclaim</h3>
      <p>They claim any time before expiry. If they never do, only you can take it back after expiry.</p></div>
  </div>

  <div class="grid">
    <div class="card">
      <h2>Create a claim</h2>
      <p>One click in demo mode: we create a throwaway testnet account for you,
      fund it with free Friendbot XLM, and lock the payment on-ledger.</p>
      <form id="create-form">
        <label>Amount (XLM, testnet)</label>
        <input id="f-amount" type="number" min="0.0000001" step="any" value="25" required />
        <label>Recipient Stellar address
          <span class="hint">— or generate a demo recipient to try the full flow yourself</span></label>
        <div class="row">
          <input id="f-recipient" type="text" placeholder="G…" autocomplete="off" spellcheck="false" required />
          <button type="button" class="ghost" id="gen-recipient" style="flex:0 0 auto">Demo recipient</button>
        </div>
        <label>Expiry <span class="hint">— recipient claims before this, you reclaim after</span></label>
        <select id="f-expiry">
          <option value="600">10 minutes (demo)</option>
          <option value="3600" selected>1 hour</option>
          <option value="86400">1 day</option>
          <option value="604800">7 days</option>
          <option value="custom">Custom date &amp; time…</option>
        </select>
        <input id="f-expiry-custom" type="datetime-local" style="display:none;margin-top:10px" />
        <label>Note <span class="hint">(optional, shown on the claim page, stored as tx memo)</span></label>
        <input id="f-note" type="text" maxlength="60" placeholder="e.g. Thanks for the design work!" />
        <div style="margin-top:22px">
          <button id="create-btn" type="submit" style="width:100%">Create payment link</button>
        </div>
        <div id="create-status" class="status"></div>
      </form>
    </div>
    <div class="card qrbox" id="result-card">
      <h2>Your payment link</h2>
      <p class="muted">Create a claim and the shareable link + QR code appear here.</p>
      <div id="result-body" style="margin-top:14px"></div>
    </div>
  </div>

  <div class="card" id="how" style="margin-top:18px">
    <h2>How it works, honestly</h2>
    <p>One <span class="mono">createClaimableBalance</span> operation with two claimants:
    the recipient with predicate <span class="mono">beforeAbsoluteTime(expiry)</span>, and you
    with <span class="mono">not(beforeAbsoluteTime(expiry))</span>. The ledger itself decides who
    may take the funds at any moment — OrbitClaim holds nothing and cannot redirect anything.
    The claim page re-reads the balance from Horizon, so what it shows comes from the ledger,
    not from trusting the link. This demo is testnet-only; the same flow works on mainnet
    with real XLM or any Stellar asset.</p>
  </div>`);

  let pendingRecipientSecret = null;
  $("#gen-recipient").addEventListener("click", () => {
    const kp = StellarSdk.Keypair.random();
    pendingRecipientSecret = kp.secret();
    $("#f-recipient").value = kp.publicKey();
    setStatus($("#create-status"), "pending",
      `Demo recipient generated: <span class="mono">${short(kp.publicKey())}</span>. ` +
      `Its key stays in this browser so you can claim as the recipient in one click.`);
  });
  $("#f-expiry").addEventListener("change", (e) => {
    $("#f-expiry-custom").style.display = e.target.value === "custom" ? "block" : "none";
  });

  $("#create-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const status = $("#create-status");
    const btn = $("#create-btn");
    const amount = $("#f-amount").value.trim();
    const recipient = $("#f-recipient").value.trim();
    const note = $("#f-note").value.trim();
    const expirySel = $("#f-expiry").value;
    const expiryEpoch = expirySel === "custom"
      ? Math.floor(new Date($("#f-expiry-custom").value).getTime() / 1000)
      : Math.floor(Date.now() / 1000) + Number(expirySel);

    if (!isValidPublicKey(recipient))
      return setStatus(status, "err", "That recipient address doesn't look like a Stellar address (it should start with G and be 56 characters).");
    if (!(Number(amount) > 0))
      return setStatus(status, "err", "Enter an amount above zero.");
    if (!Number.isFinite(expiryEpoch) || expiryEpoch < Date.now() / 1000 + 60)
      return setStatus(status, "err", "Pick an expiry at least a minute in the future — the ledger clock needs a little margin.");

    btn.disabled = true;
    btn.innerHTML = `<span class="spinner"></span> Locking funds on-ledger…`;
    try {
      const sender = await ensureDemoAccount((m) => setStatus(status, "pending", esc(m)));
      if (recipient === sender.publicKey())
        throw new Error("Recipient is your own demo account — generate a demo recipient or paste someone else's address.");
      const bal = Number(await nativeBalance(sender.publicKey()));
      if (bal < Number(amount) + 1.5)
        throw new Error(`Your demo account holds ${fmtAmount(bal)} XLM; it needs the amount plus ~1.5 XLM reserve. Lower the amount or reset the demo account from “My claims”.`);
      setStatus(status, "pending", "Submitting createClaimableBalance to Stellar testnet…");
      const { hash, balanceId } = await createOrbitClaim({
        senderKeypair: sender, recipient, amount, expiryEpoch, memo: note || undefined,
      });
      const link = claimLink(balanceId, { amount, expiryEpoch, note });
      saveRecord({
        balanceId, amount, recipient, sender: sender.publicKey(), expiryEpoch, note,
        createHash: hash, createdAt: Date.now(),
        recipientSecret: pendingRecipientSecret, // demo-only, this browser
      });
      const qr = await QRCode.toDataURL(link, { width: 440, margin: 1 });
      $("#result-body").innerHTML = `
        <img src="${qr}" alt="QR code for the payment link" />
        <div class="linkbox">
          <input id="share-link" readonly value="${esc(link)}" />
          <button type="button" class="small" id="copy-link">Copy</button>
        </div>
        <p style="margin-top:12px">
          <a class="btn small ghost" href="#/claim/${balanceId}?amount=${encodeURIComponent(amount)}&expiry=${expiryEpoch}${note ? "&note=" + encodeURIComponent(note) : ""}">Open claim page →</a>
        </p>
        <p class="muted" style="font-size:13px;margin-top:10px">
          Locked on-ledger · <a href="${explorerTxUrl(hash)}" target="_blank" rel="noopener">view transaction</a><br/>
          Expires ${new Date(expiryEpoch * 1000).toLocaleString()}</p>`;
      $("#copy-link").addEventListener("click", async () => {
        await navigator.clipboard.writeText(link);
        $("#copy-link").textContent = "Copied ✓";
      });
      setStatus(status, "ok",
        `✅ <strong>${esc(fmtAmount(amount))} XLM locked.</strong> Share the link or QR — ` +
        `the recipient can claim until ${new Date(expiryEpoch * 1000).toLocaleString()}, then only you can reclaim.`);
    } catch (err) {
      setStatus(status, "err", `⚠ ${esc(err.message ?? err)}`);
    } finally {
      btn.disabled = false;
      btn.textContent = "Create payment link";
    }
  });
}

// ---------- claim view ----------
async function viewClaim(balanceId, hints) {
  shell("", `
  <div class="card" style="max-width:640px;margin:36px auto 0">
    <span class="badge">⚠ Stellar TESTNET — no real money</span>
    <div id="claim-body"><p style="margin-top:18px"><span class="spinner"></span> Reading this claim from the ledger…</p></div>
    <div id="claim-status" class="status"></div>
  </div>`);
  const body = $("#claim-body");
  const status = $("#claim-status");
  let bal;
  try {
    bal = await getClaimableBalance(balanceId);
  } catch (err) {
    body.innerHTML = `<h2>Couldn't read the ledger</h2><p>${esc(err.message)}</p>
      <p style="margin-top:14px"><button onclick="location.reload()">Try again</button></p>`;
    return;
  }
  if (!bal) {
    body.innerHTML = `
      <div class="big-amount">Already settled</div>
      <p>This claimable balance no longer exists on-ledger — it was claimed by the
      recipient or reclaimed by the sender. Nothing is left to take, which is
      exactly how it should be: the funds could only ever go to one of them.</p>
      <p class="mono muted" style="margin-top:12px">${esc(balanceId)}</p>
      <p style="margin-top:16px"><a class="btn ghost" href="#/">Create your own claim</a></p>`;
    return;
  }

  const rec = recordFor(balanceId);
  const note = hints.note || rec?.note;
  const render = () => {
    const now = Math.floor(Date.now() / 1000);
    const expired = bal.expiryEpoch && now >= bal.expiryEpoch;
    const demo = demoKeypair();
    const keys = [];
    if (!expired) {
      if (rec?.recipientSecret) keys.push({ label: "Claim now (demo recipient)", secret: rec.recipientSecret });
      if (demo && demo.publicKey() === bal.recipient && !rec?.recipientSecret)
        keys.push({ label: "Claim now (your demo account)", secret: store.get(DEMO_KEY) });
    } else {
      if (demo && demo.publicKey() === bal.sender)
        keys.push({ label: "Reclaim to your demo account", secret: store.get(DEMO_KEY) });
    }
    body.innerHTML = `
      <p class="muted" style="margin-top:16px">${expired ? "This claim expired unclaimed." : "You've been sent a claimable payment."}</p>
      <div class="big-amount">${esc(fmtAmount(bal.amount))} ${esc(bal.asset)}</div>
      ${note ? `<p style="font-size:17px">“${esc(note)}”</p>` : ""}
      <dl class="kv">
        <dt>From</dt><dd class="mono"><a href="${explorerAccountUrl(bal.sender)}" target="_blank" rel="noopener">${short(bal.sender)}</a></dd>
        <dt>For</dt><dd class="mono"><a href="${explorerAccountUrl(bal.recipient)}" target="_blank" rel="noopener">${short(bal.recipient)}</a></dd>
        <dt>${expired ? "Expired" : "Claim before"}</dt>
        <dd>${bal.expiryEpoch ? new Date(bal.expiryEpoch * 1000).toLocaleString() : "—"}
          ${bal.expiryEpoch && !expired ? `· <span class="countdown" id="cd">${fmtCountdown(bal.expiryEpoch * 1000 - Date.now())}</span> left (approx.)` : ""}</dd>
        <dt>Balance ID</dt><dd class="mono">${esc(bal.id.slice(0, 18))}…</dd>
      </dl>
      <p>${expired
        ? "The recipient's window has closed. Only the sender can take these funds back now — enforced by the ledger, not by this page."
        : "Claiming moves the funds to the recipient account in one transaction. Before expiry, nobody else can take them — not even the sender."}</p>
      <div class="row" style="margin-top:18px">
        ${keys.map((k, i) => `<button data-claim="${i}">${esc(k.label)}</button>`).join("")}
      </div>
      <details>
        <summary>${expired ? "Reclaim with a different account" : "Claim with your own testnet account"}</summary>
        <label>Testnet secret key <span class="hint">(starts with S — testnet only, never paste a mainnet key anywhere)</span></label>
        <input id="import-secret" type="password" autocomplete="off" placeholder="S…" />
        <div style="margin-top:12px"><button class="ghost" id="import-claim">${expired ? "Reclaim" : "Claim"} with this account</button></div>
      </details>`;
    body.querySelectorAll("[data-claim]").forEach((btn) =>
      btn.addEventListener("click", () => doClaim(keys[Number(btn.dataset.claim)].secret, expired)));
    $("#import-claim").addEventListener("click", () =>
      doClaim($("#import-secret").value.trim(), expired));
    clearInterval(countdownTimer);
    if (!expired && bal.expiryEpoch) {
      countdownTimer = setInterval(() => {
        const cd = $("#cd");
        if (!cd) return clearInterval(countdownTimer);
        const left = bal.expiryEpoch * 1000 - Date.now();
        cd.textContent = fmtCountdown(left);
        if (left <= 0) render();
      }, 1000);
    }
  };

  async function doClaim(secret, expired) {
    let kp;
    try { kp = StellarSdk.Keypair.fromSecret(secret); }
    catch { return setStatus(status, "err", "That doesn't look like a valid Stellar secret key."); }
    const expected = expired ? bal.sender : bal.recipient;
    if (kp.publicKey() !== expected)
      return setStatus(status, "err",
        `This account (${short(kp.publicKey())}) is not the ${expired ? "sender" : "recipient"} of this claim (${short(expected)}), so the ledger would reject it. Use the right account.`);
    setStatus(status, "pending", `<span class="spinner"></span> ${expired ? "Reclaiming" : "Claiming"} on Stellar testnet…`);
    try {
      if (!(await accountExists(kp.publicKey()))) {
        setStatus(status, "pending", "Recipient account isn't funded yet — activating it free via Friendbot first…");
        await fundWithFriendbot(kp.publicKey());
        for (let i = 0; i < 15 && !(await accountExists(kp.publicKey())); i++)
          await new Promise((r) => setTimeout(r, 2000));
      }
      const { hash } = await claimOrbitClaim({ claimantKeypair: kp, balanceId });
      const newBal = await nativeBalance(kp.publicKey()).catch(() => null);
      setStatus(status, "ok",
        `✅ <strong>${expired ? "Reclaimed" : "Claimed"}!</strong> ${esc(fmtAmount(bal.amount))} ${esc(bal.asset)} ` +
        `moved to <span class="mono">${short(kp.publicKey())}</span>${newBal ? ` (balance now ${esc(fmtAmount(newBal))} XLM)` : ""}. ` +
        `<a href="${explorerTxUrl(hash)}" target="_blank" rel="noopener">View transaction</a>`);
      body.querySelectorAll("button").forEach((b) => (b.disabled = true));
    } catch (err) {
      setStatus(status, "err", `⚠ ${esc(err.message ?? err)}`);
    }
  }
  render();
}

// ---------- my claims ----------
async function viewMy() {
  shell("my", `
  <div class="card" style="margin-top:28px">
    <h2>My claims</h2>
    <p>Claims created in this browser, plus anything on-ledger where your demo
    account is a claimant. State is re-read from Horizon — the ledger is the truth.</p>
    <div id="my-body"><p style="margin-top:16px"><span class="spinner"></span> Loading…</p></div>
    <div id="my-status" class="status"></div>
    <details>
      <summary>Demo account</summary>
      <p class="muted" style="margin-top:8px">Your throwaway testnet account lives only in this
      browser's localStorage. Resetting creates a fresh one; old claims stay on-ledger
      but this browser forgets their keys.</p>
      <div style="margin-top:10px"><button class="ghost small" id="reset-demo">Reset demo account</button></div>
    </details>
  </div>`);
  $("#reset-demo").addEventListener("click", () => {
    localStorage.removeItem(DEMO_KEY);
    viewMy();
  });

  const demo = demoKeypair();
  const byId = new Map();
  for (const r of records()) byId.set(r.balanceId, { ...r, source: "created here" });
  if (demo) {
    try {
      for (const b of await listClaimableBalances(demo.publicKey()))
        if (!byId.has(b.id))
          byId.set(b.id, { balanceId: b.id, amount: b.amount, recipient: b.recipient,
            sender: b.sender, expiryEpoch: b.expiryEpoch, source: "on-ledger" });
    } catch { /* Horizon hiccup: local records still shown */ }
  }
  const items = [...byId.values()].sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
  const body = $("#my-body");
  if (!items.length) {
    body.innerHTML = `<p style="margin-top:16px">Nothing yet. <a href="#/">Create your first claim →</a></p>`;
    return;
  }
  body.innerHTML = items.map((r) => `
    <div class="claimitem" data-id="${esc(r.balanceId)}">
      <div style="flex:1;min-width:220px">
        <strong>${esc(fmtAmount(r.amount))} XLM</strong>
        ${r.note ? `· “${esc(r.note)}”` : ""}
        <div class="muted" style="font-size:13px">
          to <span class="mono">${short(r.recipient)}</span> ·
          expires ${r.expiryEpoch ? new Date(r.expiryEpoch * 1000).toLocaleString() : "—"} · ${esc(r.source)}
        </div>
      </div>
      <span class="pill done" data-pill>checking…</span>
      <a class="btn small ghost" href="#/claim/${esc(r.balanceId)}">Open</a>
      <button class="ghost small" data-copy>Copy link</button>
    </div>`).join("");
  body.querySelectorAll("[data-copy]").forEach((btn) =>
    btn.addEventListener("click", async () => {
      const id = btn.closest(".claimitem").dataset.id;
      const r = byId.get(id);
      await navigator.clipboard.writeText(claimLink(id, r));
      btn.textContent = "Copied ✓";
    }));
  // refresh live state per item
  for (const r of items) {
    const pill = body.querySelector(`[data-id="${r.balanceId}"] [data-pill]`);
    try {
      const live = await getClaimableBalance(r.balanceId);
      if (!live) { pill.className = "pill done"; pill.textContent = "settled"; }
      else if (live.expiryEpoch && Date.now() / 1000 >= live.expiryEpoch) {
        pill.className = "pill expired"; pill.textContent = "expired — reclaimable";
      } else { pill.className = "pill live"; pill.textContent = "claimable"; }
    } catch { pill.textContent = "unknown"; }
  }
}

// ---------- router ----------
function route() {
  const hash = location.hash || "#/";
  const [path, query] = hash.slice(1).split("?");
  const params = new URLSearchParams(query ?? "");
  const claimMatch = path.match(/^\/claim\/([0-9a-fA-F]{72})$/);
  if (claimMatch) {
    viewClaim(claimMatch[1].toLowerCase(), {
      amount: params.get("amount"), expiry: params.get("expiry"), note: params.get("note"),
    });
  } else if (path === "/my") {
    viewMy();
  } else {
    viewCreate();
    if (path === "/how" || hash === "#how")
      setTimeout(() => $("#how")?.scrollIntoView({ behavior: "smooth" }), 50);
  }
  window.scrollTo(0, 0);
}
window.addEventListener("hashchange", route);
route();

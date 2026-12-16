import { chromium } from "playwright-core";
import { writeFileSync } from "node:fs";

const BASE = "http://127.0.0.1:4173/";
const proxyUrl = process.env.https_proxy || process.env.HTTPS_PROXY;
const proxy = proxyUrl ? (() => {
  const u = new URL(proxyUrl);
  return { server: `${u.protocol}//${u.host}`,
    username: decodeURIComponent(u.username), password: decodeURIComponent(u.password),
    bypass: "127.0.0.1,localhost" };
})() : undefined;
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH ||
    process.env.HOME + "/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome",
  args: ["--no-sandbox"],
  proxy,
});
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
page.on("console", (m) => { if (m.type() === "error") console.log("[console.error]", m.text()); });
page.on("pageerror", (e) => console.log("[pageerror]", e.message));

await page.goto(BASE, { waitUntil: "networkidle" });
await page.screenshot({ path: "/tmp/orbitclaim-1-landing.png", fullPage: true });
console.log("landing h1:", await page.textContent(".hero h1"));

await page.fill("#f-amount", "5");
await page.click("#gen-recipient");
await page.fill("#f-note", "UI e2e claim");
await page.click("#create-btn");
await page.waitForSelector("#share-link", { timeout: 120_000 });
const link = await page.inputValue("#share-link");
console.log("share link:", link);
console.log("create status:", (await page.textContent("#create-status")).trim());
await page.screenshot({ path: "/tmp/orbitclaim-2-created.png", fullPage: true });

// open claim page in same browser (demo recipient key stored locally)
await page.goto(link, { waitUntil: "networkidle" });
await page.waitForSelector("[data-claim]", { timeout: 60_000 });
console.log("claim page:", (await page.textContent("#claim-body")).replace(/\s+/g, " ").slice(0, 300));
await page.screenshot({ path: "/tmp/orbitclaim-3-claim.png", fullPage: true });
await page.click("[data-claim]");
await page.waitForFunction(
  () => document.querySelector("#claim-status")?.textContent.includes("Claimed"),
  { timeout: 120_000 },
);
const claimStatus = (await page.textContent("#claim-status")).trim();
console.log("claim status:", claimStatus);
const txHref = await page.getAttribute("#claim-status a", "href");
await page.screenshot({ path: "/tmp/orbitclaim-4-claimed.png", fullPage: true });

// my claims should show it settled
await page.goto(BASE + "#/my", { waitUntil: "networkidle" });
await page.waitForFunction(
  () => document.querySelector("[data-pill]")?.textContent === "settled",
  { timeout: 60_000 },
);
console.log("my claims pill: settled ✓");
await page.screenshot({ path: "/tmp/orbitclaim-5-my.png", fullPage: true });

writeFileSync("/tmp/orbitclaim-ui-e2e.json", JSON.stringify({ link, claimStatus, txHref }, null, 2));
await browser.close();
console.log("UI E2E OK");

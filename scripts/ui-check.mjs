// Drives the real UI in the locally installed Chrome, locally or against a deployment:
//   BASE_URL=https://... SHOTS=./shots npm run test:ui
// Registers one throwaway user (ui_<timestamp>@example.com) and touches nothing else.
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
import { chromium } from "playwright-core";

const BASE = (process.env.BASE_URL ?? "http://localhost:3000").replace(/\/$/, "");
const SHOTS = process.env.SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });
const email = `ui_${Date.now()}@example.com`, pw = "UiCheck1234";
let passed = 0;
const ok = (m) => { passed++; console.log("ok -", m); };
const problems = [];

const browser = await chromium.launch({ channel: "chrome" });
const watch = (p, tag) => {
  p.on("console", (m) => m.type() === "error" && !m.location().url.includes("/api/auth/callback/credentials") /* deliberate wrong password */ && problems.push(`${tag}: ${m.text()}`));
  p.on("pageerror", (e) => problems.push(`${tag} ${new URL(p.url()).pathname}: ${e.message} ${(e.stack ?? "").split("\n").slice(1, 4).join(" ")}`));
  p.on("response", (r) => r.status() >= 500 && problems.push(`${tag}: ${r.status()} ${r.url()}`));
};
// Different timezone from most servers on purpose: "today" must be the user's day.
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, timezoneId: "Asia/Kolkata", locale: "en-IN", ...(BASE.includes("localhost") ? { extraHTTPHeaders: { "x-forwarded-for": `10.1.${Date.now() % 250}.${process.pid % 250}` } } : {}) });
const page = await ctx.newPage();
page.setDefaultTimeout(8000);
watch(page, "desktop");
const shot = (p, name, fullPage = true) => (SHOTS ? p.screenshot({ path: `${SHOTS}/${name}.png`, fullPage, timeout: 8000 }).catch((e) => console.log(`(screenshot ${name} failed: ${e.message.split("\n")[0]})`)) : null);
const btn = (name, exact = true) => page.getByRole("button", { name, exact });
const dialog = () => page.getByRole("dialog").last();
const toast = async (t) => { await page.getByRole("region", { name: "Notifications" }).getByText(t).first().waitFor(); };
const kpi = async (label) => (await page.locator('section[aria-label="Summary"] > div').filter({ hasText: label }).locator("p.tnum").first().innerText({ timeout: 1000 })).trim();
const eventually = async (fn, want) => { let got; for (let i = 0; i < 40; i++) { got = await fn().catch(() => null); if (got === want) return; await page.waitForTimeout(150); } assert.equal(got, want); };

async function addTx({ type = "Expense", amount, title, category, account, to }) {
  await btn("Add transaction").first().click();
  const d = dialog();
  await d.getByRole("button", { name: type, exact: true }).click();
  await d.getByLabel("Amount").fill(amount);
  await d.getByLabel("Title").fill(title);
  if (category) await d.getByRole("button", { name: category, exact: true }).click();
  if (account) await d.getByLabel(type === "Transfer" ? "From account" : "Account").selectOption({ label: account });
  if (to) await d.getByLabel("To account").selectOption({ label: to });
  await d.locator('button[type="submit"]').click();
  await d.waitFor({ state: "detached" });
}

try {
  await page.goto(`${BASE}/transactions?type=INCOME`);
  assert.match(page.url(), /\/login\?callbackUrl=/); ok("signed-out visitors are sent to sign in");
  await page.goto(`${BASE}/register`);
  await shot(page, "register", false);
  await page.getByLabel("Full name").fill("Asha Tester"); await page.getByLabel("Email").fill(email); await page.getByLabel("Password").fill(pw);
  await btn("Create account").click();
  await page.waitForURL("**/dashboard"); await page.getByText("Your ledger is ready.").waitFor(); ok("register -> onboarding");
  await shot(page, "onboarding", false);

  await page.goto(`${BASE}/accounts`); await btn("New account").click();
  await dialog().getByLabel("Account name").fill("Bank"); await dialog().getByLabel(/Opening balance/).fill("10,000.00"); await btn("Save").click(); await toast("Account created.");
  ok("create account");

  // Fast input right after a dialog opens must land in the right fields, even on a slow device.
  const cdp = await ctx.newCDPSession(page); await cdp.send("Emulation.setCPUThrottlingRate", { rate: 6 });
  for (let i = 0; i < 5; i++) {
    await btn("New account").click();
    await dialog().getByLabel("Account name").fill("Fast"); await dialog().getByLabel(/Opening balance/).fill("42.00");
    assert.deepEqual([await dialog().getByLabel("Account name").inputValue(), await dialog().getByLabel(/Opening balance/).inputValue()], ["Fast", "42.00"]);
    await btn("Cancel").click(); await dialog().waitFor({ state: "detached" });
  }
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 }); ok("dialogs never steal focus while typing");

  await page.goto(`${BASE}/dashboard`);
  await btn("Add transaction").first().click();
  await page.waitForTimeout(150); assert.equal(await dialog().getByLabel("Amount").evaluate((e) => e === document.activeElement), true);
  await dialog().locator('button[type="submit"]').click(); await dialog().getByText("Enter an amount").waitFor(); ok("form focuses first field and shows inline errors");
  await page.keyboard.press("Escape"); await dialog().waitFor({ state: "detached" });
  await addTx({ type: "Income", amount: "50000.50", title: "Salary", category: "Salary", account: "Bank (INR)" });
  await addTx({ amount: "1200.25", title: "Dinner", category: "Food & Dining", account: "Bank (INR)" });
  await addTx({ type: "Transfer", amount: "3000", title: "ATM", account: "Bank (INR)", to: "Cash" });
  await eventually(() => kpi("Total balance"), "₹58,800.25"); assert.equal(await kpi("Total income"), "₹50,000.50"); assert.equal(await kpi("Total expenses"), "₹1,200.25"); assert.equal(await kpi("Net savings"), "+₹48,800.25");
  ok("dashboard totals: income, expense, transfer excluded");
  const localDay = await page.evaluate(() => new Date().getDate());
  assert.ok((await page.locator("main").innerText()).split("\n")[0].includes(` ${localDay} `)); ok("dashboard date is the user's local day");

  await page.goto(`${BASE}/accounts`);
  const bal = (n) => page.locator("main div.rounded-xl").filter({ has: page.getByRole("button", { name: `Edit ${n}`, exact: true }) }).locator("p.tnum").first().innerText({ timeout: 1000 });
  await eventually(() => bal("Bank"), "₹55,800.25"); assert.equal(await bal("Cash"), "₹3,000.00"); ok("account balances after transfer");

  await page.goto(`${BASE}/transactions`);
  await page.getByRole("button", { name: "View details for Dinner" }).click(); await btn("Edit").click();
  await dialog().getByLabel("Amount").fill("2000"); await btn("Save changes").click(); await toast("Transaction updated"); await page.getByText("−₹2,000.00").waitFor(); ok("edit transaction");
  if (process.env.STALL) {
    // Simulated stalled connection: the form must recover by itself.
    await page.route("**/api/transactions/*", () => {}); await page.getByRole("button", { name: "View details for Dinner" }).click(); await btn("Edit").click(); await btn("Save changes").click();
    await page.getByText("This is taking too long.").waitFor({ timeout: 25000 }); assert.equal(await btn("Save changes").isEnabled(), true); await page.unroute("**/api/transactions/*"); await page.keyboard.press("Escape"); ok("stalled request ends with a message and the form stays usable");
  }
  await page.getByRole("button", { name: "View details for ATM" }).click(); await btn("Delete").click(); await page.waitForTimeout(150);
  await page.keyboard.press("Escape"); await page.waitForTimeout(100); assert.equal(await page.getByRole("dialog").count(), 1); ok("Escape closes only the top dialog");
  await btn("Delete").click(); await page.getByRole("dialog").last().getByRole("button", { name: "Delete", exact: true }).click(); await toast("Deleted"); await page.getByText("ATM").first().waitFor({ state: "detached" }).catch(() => {});
  await page.goto(`${BASE}/accounts`); await eventually(() => bal("Bank"), "₹58,000.50"); assert.equal(await bal("Cash"), "₹0.00"); ok("deleting the transfer restores both balances");
  await page.goto(`${BASE}/transactions`); await page.getByLabel("Search transactions").fill("dINNer"); await page.waitForURL(/q=/); await page.getByText("1 matching transaction").waitFor(); ok("search");
  await page.getByLabel("Search transactions").pressSequentially(" zz", { delay: 200 }); await page.waitForTimeout(900); assert.equal(await page.getByLabel("Search transactions").inputValue(), "dINNer zz"); await btn("Clear filters").click(); await page.getByRole("button", { name: "View details for Salary" }).waitFor(); assert.equal(await page.getByLabel("Search transactions").inputValue(), ""); ok("typing is never overwritten; clear filters works");

  await page.goto(`${BASE}/budgets`); await btn("New budget").click();
  await dialog().getByLabel("Applies to").selectOption({ label: "Food & Dining" }); await dialog().getByLabel("Monthly limit").fill("1500"); await btn("Create budget").click(); await toast("Budget created.");
  await page.getByText("₹500.00 over budget").waitFor(); await page.getByText("133.3%").waitFor(); ok("budget: spent, percentage and overspend");
  await page.goto(`${BASE}/analytics?range=30d`); await page.getByText("Highest spending categories").waitFor(); assert.ok((await page.locator('section[aria-label="Key figures"]').innerText()).includes("₹2,000.00")); ok("analytics match");
  await page.goto(`${BASE}/categories`); await btn("New category").click(); await dialog().getByLabel("Name").fill("Pets"); await btn("PawPrint").click(); await btn("Save").click(); await toast("Category created."); ok("create category");

  await btn("Sign out").first().click(); await page.waitForURL("**/login**");
  await page.goto(`${BASE}/dashboard`); await page.waitForURL("**/login**"); ok("sign out protects pages");
  await page.goto(`${BASE}/login?callbackUrl=${encodeURIComponent("https://evil.example")}`);
  await page.getByLabel("Email").fill(email); await page.getByLabel("Password").fill("wrong-pass1"); await btn("Sign in").click(); await page.getByText("Incorrect email or password.").waitFor();
  await page.getByLabel("Password").fill(pw); await btn("Sign in").click(); await page.waitForURL(`${BASE}/dashboard`);
  await eventually(() => kpi("Total balance"), "₹58,000.50"); await page.reload(); assert.equal(await kpi("Total balance"), "₹58,000.50"); ok("data persists across sign-out and refresh; no open redirect");

  await page.goto(`${BASE}/settings`); await btn("Load sample data").click(); await toast("Sample data loaded"); ok("load sample data");

  // Every page at every size, in parallel: no horizontal overflow; screenshots for review.
  const storageState = await ctx.storageState();
  const paths = ["dashboard", "transactions", "budgets", "analytics", "accounts", "categories", "settings"];
  await Promise.all([["desktop", 1440, 900], ["tablet", 820, 1180], ["mobile", 375, 812]].map(async ([tag, width, height]) => {
    const c = await browser.newContext({ viewport: { width, height }, storageState, timezoneId: "Asia/Kolkata" });
    const p = await c.newPage(); watch(p, tag);
    for (const path of paths) {
      await p.goto(`${BASE}/${path}`, { waitUntil: "networkidle" });
      const over = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      if (over > 0) problems.push(`${tag} /${path}: overflows by ${over}px`);
      const unlabeled = await p.evaluate(() => [...document.querySelectorAll("main input,main select,main textarea,button")].filter((e) => !(e.labels?.length || e.getAttribute("aria-label") || e.textContent.trim())).length);
      if (unlabeled) problems.push(`${tag} /${path}: ${unlabeled} unlabeled controls`);
      await shot(p, `${tag}-${path}`);
    }
    if (tag !== "desktop") {
      await p.getByRole("button", { name: "Open navigation" }).click(); await shot(p, `${tag}-nav`, false);
      await p.getByRole("dialog").getByRole("link", { name: "Budgets" }).click(); await p.waitForURL("**/budgets"); await p.getByRole("dialog").waitFor({ state: "detached" });
      await p.getByRole("button", { name: "Add transaction" }).last().click(); await p.waitForTimeout(300); await shot(p, `${tag}-add`, false);
    }
    await c.close();
  }));
  ok("7 pages at desktop, tablet and mobile; navigation drawer works");

  await page.getByRole("button", { name: "Toggle light / dark theme" }).first().click(); await page.goto(`${BASE}/dashboard`); assert.equal(await page.evaluate(() => document.documentElement.classList.contains("dark")), true); await shot(page, "dark-dashboard"); ok("dark theme persists");
  await page.goto(`${BASE}/settings`); await btn("Remove sample data").click(); await dialog().getByRole("button", { name: "Remove sample data" }).click(); await toast("Sample data removed");
  await page.goto(`${BASE}/dashboard`); await eventually(() => kpi("Total balance"), "₹58,000.50"); ok("removing sample data restores the exact original figures");
} catch (e) {
  await shot(page, "FAILURE"); console.error("FAILED:", e.message, "\nat", page.url()); process.exitCode = 1;
} finally { await browser.close(); }
if (problems.length) { console.log("\nBrowser problems:\n" + [...new Set(problems)].join("\n")); process.exitCode = 1; } else console.log("no console errors, server errors, overflow or unlabeled controls");
console.log(`${passed} UI checks passed (user ${email})`);

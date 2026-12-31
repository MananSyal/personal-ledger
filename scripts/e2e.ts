// End-to-end API test against a running server (default http://localhost:3000).
// Uses a throwaway user and talks to the real database.
import assert from "node:assert/strict";
import { getAccounts, getBudgetRows, getAnalytics, getDashboard, queryTransactions, toUserDTO } from "../src/lib/data";
import { prisma } from "../src/lib/db";
import { addDays, currentMonth, todayDay } from "../src/lib/dates";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
type J = { fieldErrors: Record<string, string>; data: { id: string; transactions: number; reassigned: number }; user?: { email: string } };
let passed = 0;
const ok = (name: string) => { passed++; console.log("ok -", name); };

const rnd = (n: number) => Math.floor(Math.random() * n);

class Client {
  // A private address per client, so rate limits are tested deliberately and not by accident.
  ip = `10.${rnd(255)}.${rnd(255)}.${rnd(255)}`;
  cookies = new Map<string, string>();
  private store(res: Response) {
    for (const c of res.headers.getSetCookie()) { const [kv] = c.split(";"); const i = kv.indexOf("="); this.cookies.set(kv.slice(0, i), kv.slice(i + 1)); }
  }
  private header() { return [...this.cookies].map(([k, v]) => `${k}=${v}`).join("; "); }
  async req(method: string, path: string, body?: unknown, extra: RequestInit = {}) {
    const res = await fetch(BASE + path, { method, redirect: "manual", headers: { cookie: this.header(), "x-forwarded-for": this.ip, ...(body !== undefined ? { "content-type": "application/json" } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined, ...extra });
    this.store(res);
    return res;
  }
  async json(method: string, path: string, body?: unknown) { const r = await this.req(method, path, body); return { status: r.status, body: (await r.json()) as J }; }
  async login(email: string, password: string) {
    const csrf = (await (await this.req("GET", "/api/auth/csrf")).json()) as { csrfToken: string };
    const r = await this.req("POST", "/api/auth/callback/credentials", undefined, { headers: { cookie: this.header(), "x-forwarded-for": this.ip, "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ csrfToken: csrf.csrfToken, email, password, json: "true" }).toString() });
    await r.text();
    const s = (await (await this.req("GET", "/api/auth/session")).json()) as J;
    return s?.user?.email ?? null;
  }
}

/** Removes this run's throwaway users (transactions first: they restrict account deletion). */
async function wipe(emails: string[]) {
  const where = { user: { email: { in: emails } } };
  await prisma.transaction.deleteMany({ where });
  await prisma.user.deleteMany({ where: { email: { in: emails } } });
}

async function main() {
  const stamp = Date.now();
  const e1 = `e2e1_${stamp}@example.com`, e2 = `e2e2_${stamp}@example.com`;
  const pw = "Passw0rdTest";
  const a = new Client(), b = new Client(), anon = new Client();

  // --- auth
  let r = await anon.json("POST", "/api/register", { name: "A", email: "bad", password: "x" });
  assert.equal(r.status, 400); assert.ok(r.body.fieldErrors.email && r.body.fieldErrors.password); ok("register validates input");
  r = await a.json("POST", "/api/register", { name: "Alice Test", email: e1, password: pw }); assert.equal(r.status, 200); ok("register");
  r = await a.json("POST", "/api/register", { name: "Alice Test", email: e1, password: pw }); assert.equal(r.status, 409); ok("duplicate email rejected");
  assert.equal(await a.login(e1, "wrong-password1"), null); ok("wrong password rejected");
  assert.equal(await a.login(e1, pw), e1); ok("login");
  r = await anon.json("GET", "/api/export").catch(() => ({ status: 0, body: {} as J })); assert.equal(r.status, 401); ok("export requires auth");
  r = await anon.json("POST", "/api/transactions", {}); assert.equal(r.status, 401); ok("API rejects unauthenticated writes");
  const dash = await anon.req("GET", "/dashboard"); assert.ok([302, 307].includes(dash.status) && (dash.headers.get("location") ?? "").includes("/login")); ok("private pages redirect to /login");
  r = await b.json("POST", "/api/register", { name: "Bob Test", email: e2, password: pw }); assert.equal(await b.login(e2, pw), e2);

  const user = await prisma.user.findUniqueOrThrow({ where: { email: e1 } });
  const user2 = await prisma.user.findUniqueOrThrow({ where: { email: e2 } });
  const cats = await prisma.category.findMany({ where: { userId: user.id } });
  const cat = (n: string, t: string) => cats.find((c) => c.name === n && c.type === t)!.id;
  assert.equal(cats.length, 18); ok("default categories created (12 expense + 6 income)");
  assert.equal(user.passwordHash.startsWith("$2"), true); ok("password stored as bcrypt hash");

  // --- accounts
  r = await a.json("POST", "/api/accounts", { name: "Bank", type: "BANK", openingBalance: "1000.00", currency: "INR" }); assert.equal(r.status, 200); const bank = r.body.data.id;
  r = await a.json("POST", "/api/accounts", { name: "Savings", type: "SAVINGS", openingBalance: "0", currency: "INR" }); const sav = r.body.data.id;
  r = await a.json("POST", "/api/accounts", { name: "USD acct", type: "BANK", openingBalance: "0", currency: "USD" }); const usd = r.body.data.id;
  const bal = async (id: string) => (await getAccounts(user.id)).find((x) => x.id === id)!.balance;
  assert.equal(await bal(bank), 100000); ok("opening balance respected");

  // --- transactions
  const today = todayDay();
  const tx = (o: object) => ({ title: "t", amount: "10", type: "EXPENSE", date: today, accountId: bank, categoryId: cat("Groceries", "EXPENSE"), ...o });
  r = await a.json("POST", "/api/transactions", tx({ amount: "0" })); assert.equal(r.status, 400); assert.ok(r.body.fieldErrors.amount); ok("amount must be > 0");
  r = await a.json("POST", "/api/transactions", tx({ amount: "10.123" })); assert.equal(r.status, 400); ok("more than 2 decimals rejected");
  r = await a.json("POST", "/api/transactions", tx({ date: "2027-02-30" })); assert.equal(r.status, 400); assert.ok(r.body.fieldErrors.date); ok("invalid date rejected");
  r = await a.json("POST", "/api/transactions", tx({ title: " " })); assert.equal(r.status, 400); ok("title required");
  r = await a.json("POST", "/api/transactions", tx({ categoryId: cat("Salary", "INCOME") })); assert.equal(r.status, 400); ok("category type must match tx type");
  r = await a.json("POST", "/api/transactions", tx({ type: "INCOME", title: "Salary", amount: "5000.50", categoryId: cat("Salary", "INCOME") })); assert.equal(r.status, 200); const inc = r.body.data.id;
  r = await a.json("POST", "/api/transactions", tx({ title: "Food", amount: "120.25", categoryId: cat("Groceries", "EXPENSE") })); const exp = r.body.data.id;
  assert.equal(await bal(bank), 100000 + 500050 - 12025); ok("income increases and expense decreases balance");
  r = await a.json("POST", "/api/transactions", { title: "Move", amount: "200", type: "TRANSFER", date: today, accountId: bank, toAccountId: sav }); assert.equal(r.status, 200); const trf = r.body.data.id;
  assert.equal(await bal(bank), 100000 + 500050 - 12025 - 20000); assert.equal(await bal(sav), 20000); ok("transfer moves money between accounts");
  r = await a.json("POST", "/api/transactions", { title: "x", amount: "5", type: "TRANSFER", date: today, accountId: bank, toAccountId: bank }); assert.equal(r.status, 400); ok("transfer to same account rejected");
  r = await a.json("POST", "/api/transactions", { title: "x", amount: "5", type: "TRANSFER", date: today, accountId: bank, toAccountId: usd }); assert.equal(r.status, 400); ok("cross-currency transfer rejected");

  const u = toUserDTO(user);
  const month = currentMonth();
  const an = await getAnalytics(user.id, u, `${month}-01`, today);
  assert.equal(an.income, 500050); assert.equal(an.expenses, 12025); assert.equal(an.net, 488025); assert.equal(an.savingsRate, 97.6); ok("analytics exclude transfers: income/expense/net/savings rate");

  // --- edit & delete recalculation
  r = await a.json("PATCH", `/api/transactions/${exp}`, tx({ title: "Food", amount: "220.75", categoryId: cat("Groceries", "EXPENSE") })); assert.equal(r.status, 200);
  assert.equal(await bal(bank), 100000 + 500050 - 22075 - 20000); ok("editing an expense recalculates balance");
  r = await a.json("PATCH", `/api/transactions/${trf}`, { title: "Move", amount: "50", type: "EXPENSE", date: today, accountId: bank, categoryId: cat("Other", "EXPENSE") }); assert.equal(r.status, 200);
  assert.equal(await bal(sav), 0); assert.equal(await bal(bank), 100000 + 500050 - 22075 - 5000); ok("changing transfer -> expense reverses the transfer effect");
  r = await a.json("DELETE", `/api/transactions/${inc}`); assert.equal(r.status, 200);
  assert.equal(await bal(bank), 100000 - 22075 - 5000); ok("deleting income reverses its effect");

  // --- budgets
  r = await a.json("POST", "/api/budgets", { month, categoryId: null, amount: "300" }); assert.equal(r.status, 200);
  r = await a.json("POST", "/api/budgets", { month, categoryId: cat("Groceries", "EXPENSE"), amount: "200" }); assert.equal(r.status, 200);
  r = await a.json("POST", "/api/budgets", { month, categoryId: cat("Groceries", "EXPENSE"), amount: "250" }); assert.equal(r.status, 409); ok("duplicate budget rejected");
  r = await a.json("POST", "/api/budgets", { month, categoryId: cat("Salary", "INCOME"), amount: "250" }); assert.equal(r.status, 400); ok("income category can't be budgeted");
  const rows = await getBudgetRows(user.id, month, "INR", today);
  const overall = rows.find((x) => !x.categoryId)!, groc = rows.find((x) => x.categoryId)!;
  assert.deepEqual([overall.spent, overall.remaining, overall.state], [27075, 30000 - 27075, "warn"]);
  assert.deepEqual([groc.spent, groc.remaining, groc.state], [22075, 20000 - 22075, "over"]); ok("budget usage from real expenses (income ignored); warn/over states");

  // --- categories
  r = await a.json("DELETE", `/api/categories/${cat("Groceries", "EXPENSE")}`, {}); assert.equal(r.status, 409); ok("deleting a category in use is blocked");
  r = await a.json("POST", "/api/categories", { name: "Pets", type: "EXPENSE", icon: "PawPrint", color: "#123456" }); assert.equal(r.status, 200); const pets = r.body.data.id;
  r = await a.json("POST", "/api/categories", { name: "pets", type: "EXPENSE", icon: "PawPrint", color: "#123456" }); void r;
  r = await a.json("PATCH", `/api/categories/${pets}`, { name: "Pet care", icon: "Heart", color: "#654321" }); assert.equal(r.status, 200);
  r = await a.json("DELETE", `/api/categories/${cat("Groceries", "EXPENSE")}`, { reassignTo: pets }); assert.equal(r.status, 200); assert.equal(r.body.data.reassigned, 1);
  assert.equal((await prisma.budget.count({ where: { userId: user.id, categoryId: null } })), 1); ok("category delete with reassignment keeps history");
  assert.equal((await prisma.transaction.findUniqueOrThrow({ where: { id: exp } })).categoryId, pets);

  // --- accounts safety
  r = await a.json("DELETE", `/api/accounts/${bank}`); assert.equal(r.status, 409); ok("account with history can't be deleted");
  r = await a.json("PATCH", `/api/accounts/${bank}`, { name: "Bank", type: "BANK", openingBalance: "1000", currency: "USD" }); assert.equal(r.status, 409); ok("currency locked once transactions exist");
  r = await a.json("DELETE", `/api/accounts/${usd}`); assert.equal(r.status, 200);

  // --- isolation
  r = await b.json("PATCH", `/api/transactions/${exp}`, tx({})); assert.equal(r.status, 404); ok("other user can't edit my transaction");
  r = await b.json("DELETE", `/api/transactions/${exp}`); assert.equal(r.status, 404);
  r = await b.json("DELETE", `/api/accounts/${sav}`); assert.equal(r.status, 404);
  r = await b.json("POST", "/api/transactions", tx({ accountId: bank, categoryId: (await prisma.category.findFirst({ where: { userId: user2.id, name: "Groceries" } }))!.id })); assert.equal(r.status, 400); ok("can't post into another user's account");
  r = await b.json("POST", "/api/transactions", tx({ accountId: (await prisma.account.findFirstOrThrow({ where: { userId: user2.id } })).id })); assert.equal(r.status, 400); ok("can't use another user's category");
  r = await b.json("DELETE", `/api/budgets/${overall.id}`); assert.equal(r.status, 404); ok("can't touch another user's budget");
  assert.equal(await prisma.transaction.count({ where: { userId: user2.id } }), 0);

  // --- demo data
  r = await a.json("POST", "/api/demo"); assert.equal(r.status, 200); assert.ok(r.body.data.transactions > 50);
  r = await a.json("POST", "/api/demo"); assert.equal(r.status, 409);
  const realBefore = await prisma.transaction.count({ where: { userId: user.id, isDemo: false } });
  assert.equal(realBefore, 2); ok("demo data loads once and is flagged separately");
  r = await a.json("DELETE", "/api/demo"); assert.equal(r.status, 200);
  assert.equal(await prisma.transaction.count({ where: { userId: user.id } }), 2); assert.equal(await prisma.account.count({ where: { userId: user.id, isDemo: true } }), 0); ok("removing demo data leaves real records untouched");

  // --- integrity
  const key = `key-${stamp}`;
  const before = await prisma.transaction.count({ where: { userId: user.id } });
  const dups = await Promise.all([1, 2, 3, 4, 5].map(() => a.json("POST", "/api/transactions", tx({ title: "Once", categoryId: pets, clientKey: key }))));
  assert.ok(dups.every((d) => d.status === 200)); assert.equal(new Set(dups.map((d) => d.body.data.id)).size, 1);
  assert.equal(await prisma.transaction.count({ where: { userId: user.id } }), before + 1); ok("5 parallel identical submissions create exactly one transaction");
  await a.json("DELETE", `/api/transactions/${dups[0].body.data.id}`);
  const race = await Promise.all([1, 2, 3, 4].map(() => a.json("POST", "/api/budgets", { month: "2030-01", categoryId: null, amount: "10" })));
  assert.deepEqual(race.map((x) => x.status).sort(), [200, 409, 409, 409]); ok("concurrent duplicate budgets: one wins, the rest get 409");
  r = await a.json("POST", "/api/categories", { name: "PET CARE", type: "EXPENSE", icon: "Heart", color: "#654321" }); assert.equal(r.status, 409); ok("category names are unique ignoring case");
  await assert.rejects(prisma.transaction.update({ where: { id: exp }, data: { amount: BigInt(-1) } })); await assert.rejects(prisma.transaction.update({ where: { id: exp }, data: { categoryId: null } })); ok("database rejects non-positive amounts and malformed rows");
  r = await a.json("POST", "/api/transactions", tx({ amount: "12,50", categoryId: pets })); assert.equal(r.status, 400);
  for (const bad of ["-5", "1e3", "NaN", "99999999999999", null, {}]) assert.equal((await a.json("POST", "/api/transactions", tx({ amount: bad, categoryId: pets }))).status, 400); ok("ambiguous, negative and malformed amounts rejected");

  // --- currencies never mixed
  r = await a.json("POST", "/api/accounts", { name: "Dollar", type: "BANK", openingBalance: "0", currency: "USD" }); const usd2 = r.body.data.id;
  r = await a.json("POST", "/api/transactions", tx({ title: "USD coffee", amount: "7", accountId: usd2, categoryId: pets })); const usdTx = r.body.data.id;
  const list = await queryTransactions(user.id, "INR", {}); assert.equal(list.expenses, 27075); assert.equal(list.total, 3); ok("transaction totals never add different currencies together");

  // --- scheduled entries
  const dash0 = await getDashboard(user.id, month, u, today);
  r = await a.json("POST", "/api/transactions", tx({ title: "Future rent", amount: "999", date: addDays(today, 3), categoryId: pets })); const fut = r.body.data.id;
  const dash1 = await getDashboard(user.id, month, u, today);
  assert.deepEqual([dash1.balance.value, dash1.expenses.value, dash1.budgets[0].spent], [dash0.balance.value, dash0.expenses.value, dash0.budgets[0].spent]);
  assert.equal(dash0.balance.value, 100000 - 22075 - 5000); ok("scheduled entries don't affect balance, totals or budgets before their date");
  for (const id of [usdTx, fut]) await a.json("DELETE", `/api/transactions/${id}`);
  await a.json("DELETE", `/api/accounts/${usd2}`);

  // --- randomized reconciliation: API + SQL vs an independent in-memory ledger
  {
    const c = new Client(); const e3 = `e2e3_${stamp}@example.com`;
    await c.json("POST", "/api/register", { name: "Carol Test", email: e3, password: pw }); await c.login(e3, pw);
    const cu = await prisma.user.findUniqueOrThrow({ where: { email: e3 } });
    const cc = await prisma.category.findMany({ where: { userId: cu.id } });
    const accs: string[] = []; const opening: Record<string, number> = {};
    for (const o of [123456, 0, -98765]) { const x = await c.json("POST", "/api/accounts", { name: `A${o}`, type: "BANK", currency: "INR", openingBalance: (o / 100).toFixed(2) }); accs.push(x.body.data.id); opening[x.body.data.id] = o; }
    type M = { type: string; amt: number; from: string; to: string | null; cat: string | null };
    const model = new Map<string, M>();
    const make = () => {
      const type = ["INCOME", "EXPENSE", "TRANSFER"][rnd(3)]; const amt = 1 + rnd(5_000_000); const fi = rnd(3);
      const m: M = { type, amt, from: accs[fi], to: type === "TRANSFER" ? accs[(fi + 1 + rnd(2)) % 3] : null, cat: type === "TRANSFER" ? null : cc.filter((k) => k.type === type)[rnd(6)].id };
      const s = String(amt).padStart(3, "0");
      return { m, body: { title: "r", type, amount: `${s.slice(0, -2)}.${s.slice(-2)}`, date: today, accountId: m.from, toAccountId: m.to, categoryId: m.cat } };
    };
    for (let i = 0; i < 160; i++) {
      const ids = [...model.keys()]; const op = Math.random(); const { m, body } = make();
      if (ids.length < 10 || op < 0.55) { const x = await c.json("POST", "/api/transactions", body); assert.equal(x.status, 200); model.set(x.body.data.id, m); }
      else { const id = ids[rnd(ids.length)]; if (op < 0.8) { assert.equal((await c.json("PATCH", `/api/transactions/${id}`, body)).status, 200); model.set(id, m); } else { assert.equal((await c.json("DELETE", `/api/transactions/${id}`)).status, 200); model.delete(id); } }
    }
    const expd = { ...opening }; let inc2 = 0, ex2 = 0; const byCat = new Map<string, number>();
    for (const m of model.values()) {
      if (m.type === "INCOME") { expd[m.from] += m.amt; inc2 += m.amt; }
      else { expd[m.from] -= m.amt; if (m.to) expd[m.to] += m.amt; else { ex2 += m.amt; byCat.set(m.cat!, (byCat.get(m.cat!) ?? 0) + m.amt); } }
    }
    for (const x of await getAccounts(cu.id)) if (x.id in expd) assert.equal(x.balance, expd[x.id]);
    const d = await getDashboard(cu.id, month, toUserDTO(cu), today);
    assert.deepEqual([d.income.value, d.expenses.value, d.net.value], [inc2, ex2, inc2 - ex2]);
    assert.equal(d.balance.value, Object.values(expd).reduce((p, q) => p + q, 0));
    for (const b2 of d.breakdown) assert.equal(b2.total, byCat.get(b2.id));
    const an2 = await getAnalytics(cu.id, toUserDTO(cu), `${month}-01`, today);
    assert.deepEqual([an2.income, an2.expenses, an2.categories.reduce((p, q) => p + q.total, 0)], [inc2, ex2, ex2]);
    ok("160 random creates/edits/deletes reconcile to the paisa (balances, dashboard, analytics, categories)");

    // deleted user: valid cookie, no account -> must land on /login, not loop
    await prisma.user.delete({ where: { id: cu.id } }).catch(async () => { await wipe([e3]); });
    assert.equal((await c.json("POST", "/api/demo")).status, 401);
    const lg = await c.req("GET", "/login"); assert.equal(lg.status, 200); ok("session of a deleted user is dead and doesn't cause a redirect loop");
  }

  // --- attack surface
  assert.equal((await queryTransactions(user2.id, "INR", { accountId: bank })).total, 0);
  const bx = await (await b.req("GET", "/api/export")).text(); assert.ok(!bx.includes("Food")); ok("filters and export can't read another user's rows");
  assert.equal((await b.json("PATCH", "/api/settings", { name: "Bob Test", email: e2, currency: "INR", theme: "system", dateFormat: "DD/MM/YYYY", defaultAccountId: bank })).status, 400);
  assert.equal((await b.json("PATCH", `/api/accounts/${bank}`, { name: "x", type: "BANK", openingBalance: "0", currency: "INR" })).status, 404);
  assert.equal((await b.json("PATCH", `/api/categories/${pets}`, { name: "x", icon: "Heart", color: "#000000" })).status, 404);
  assert.equal((await b.json("PATCH", `/api/budgets/${overall.id}`, { amount: "1" })).status, 404); ok("accounts, categories, budgets and default account are IDOR-safe");
  const xs = "<script>alert(1)</script>";
  r = await a.json("POST", "/api/transactions", tx({ title: xs, categoryId: pets })); const xid = r.body.data.id;
  const xh = await (await a.req("GET", "/transactions")).text(); assert.ok(!xh.includes(xs)); await a.json("DELETE", `/api/transactions/${xid}`); ok("stored markup is escaped (XSS)");
  assert.equal((await queryTransactions(user.id, "INR", { q: "' OR 1=1 --" })).total, 0); assert.equal((await queryTransactions(user.id, "INR", { q: "%" })).total, 0); ok("search treats SQL and wildcard characters literally");
  const xo = await a.req("POST", "/api/demo", undefined, { headers: { cookie: [...a.cookies].map(([k, v]) => `${k}=${v}`).join("; "), origin: "https://evil.example" } }); assert.equal(xo.status, 403); ok("cross-origin writes blocked (CSRF)");
  for (const p of ["/transactions?page=1e30", "/transactions?page=-4", "/transactions?page=1.5", "/transactions?q=a&q=b", "/transactions?q=%00", "/transactions?from=zzz&to=9999-99-99", "/dashboard?m=0000-01", "/dashboard?m=a&m=b", "/dashboard?m=2099-01", "/budgets?m=9999-12", "/analytics?range=custom&from=2099-01-01&to=2099-02-01", "/analytics?range=x&range=y"]) assert.equal((await a.req("GET", p)).status, 200, p);
  ok("malformed URLs never produce a server error");
  assert.equal((await a.req("GET", "/nope")).status, 404);
  const hd = (await anon.req("GET", "/login")).headers; assert.match(hd.get("content-security-policy") ?? "", /nonce-/); assert.equal(hd.get("x-frame-options"), "DENY"); assert.equal(hd.get("x-powered-by"), null); ok("404 page and security headers present");
  const brute = new Client(); for (let i = 0; i < 9; i++) await brute.login(e2, "Wrong12345");
  assert.equal(await brute.login(e2, pw), null); assert.equal(await new Client().login(e2, pw), e2); ok("brute force is throttled without locking the owner out elsewhere");
  r = await a.json("PATCH", "/api/settings", { name: "Alice T", email: `new_${e1}`, currency: "INR", theme: "dark", dateFormat: "YYYY-MM-DD", defaultAccountId: null }); assert.equal(r.status, 400); assert.ok(r.body.fieldErrors.currentPassword); ok("changing the sign-in email requires the password");
  const other = new Client(); assert.equal(await other.login(e2, pw), e2);
  r = await b.json("POST", "/api/settings/password", { currentPassword: pw, newPassword: "Changed123" }); assert.equal(r.status, 200);
  assert.equal((await other.json("POST", "/api/demo")).status, 401); assert.equal(await new Client().login(e2, pw), null); assert.equal(await b.login(e2, "Changed123"), e2); ok("password change revokes other sessions; only the new password works");
  const two = await Promise.all([b.json("POST", "/api/demo"), b.json("POST", "/api/demo")]); assert.deepEqual(two.map((x) => x.status).sort(), [200, 409]); ok("double-clicking sample data loads it once");

  // --- persistence across sign-out
  const beforeOut = await prisma.transaction.count({ where: { userId: user.id } });
  const cs = (await (await a.req("GET", "/api/auth/csrf")).json()) as { csrfToken: string };
  await a.req("POST", "/api/auth/signout", undefined, { headers: { cookie: [...a.cookies].map(([k, v]) => `${k}=${v}`).join("; "), "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ csrfToken: cs.csrfToken, json: "true" }).toString() });
  assert.equal((await a.json("POST", "/api/demo")).status, 401); assert.equal(await a.login(e1, pw), e1);
  assert.ok((await (await a.req("GET", "/transactions")).text()).includes("Food")); assert.equal(await prisma.transaction.count({ where: { userId: user.id } }), beforeOut); ok("sign out ends the session; data is still there after signing back in");

  // --- settings & pages render
  r = await a.json("PATCH", "/api/settings", { name: "Alice T", email: e1, currency: "USD", theme: "dark", dateFormat: "YYYY-MM-DD", defaultAccountId: null }); assert.equal(r.status, 200); ok("settings update");
  r = await a.json("POST", "/api/settings/password", { currentPassword: "nope12345", newPassword: "NewPass123" }); assert.equal(r.status, 400);
  for (const p of ["/dashboard", "/transactions?q=Food&sort=amount&dir=desc", "/budgets", "/analytics", "/analytics?range=30d", "/accounts", "/categories", "/settings"]) {
    const res = await a.req("GET", p); const html = await res.text(); assert.equal(res.status, 200, p); assert.ok(!html.includes("Application error"), p);
  }
  ok("all pages render (200) for a signed-in user");

  await wipe([e1, e2]);
  console.log(`\n${passed} checks passed`);
}
if (!/localhost|127\.0\.0\.1/.test(BASE)) throw new Error("e2e.ts writes directly to the local database; use test:ui against remote deployments.");
main().then(() => prisma.$disconnect()).catch(async (e) => { console.error("FAILED:", e); await prisma.$disconnect(); process.exit(1); });

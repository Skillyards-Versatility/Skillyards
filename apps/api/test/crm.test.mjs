// Node 24. Replace the DB client before importing any application code.
// No .env files, network calls, provider keys or external database required.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { randomUUID, createHmac } from "node:crypto";

const pg = new PGlite();
globalThis.crmTestDb = drizzle(pg);
const api = new URL("../src/", import.meta.url);
const migrations = new URL("../../../packages/db/migrations/", import.meta.url);
const client = new URL("../src/client.js", migrations).href;
const hook = registerHooks({
  resolve(name, ctx, next) {
    if (name.startsWith("@/")) name = new URL(name.slice(2), api).href;
    if (
      (name.startsWith(api.href) ||
        (ctx.parentURL?.startsWith(api.href) && name.startsWith("."))) &&
      !name.endsWith(".js")
    )
      name += ".js";
    return next(name, ctx);
  },
  load(url, ctx, next) {
    const source =
      url === client
        ? "export const db = globalThis.crmTestDb"
        : url === new URL("lib/auth.js", api).href
          ? "export const getRequestContext = req => ({session:req.session, log(){}, warn(){}, error(...args){console.error(...args)}})"
          : url === new URL("lib/rateLimiter.js", api).href
            ? "export const DEFAULT_RATE_LIMIT = {}; export const checkRateLimit = async () => ({limited:false})"
            : null;
    if (source) return { source, format: "module", shortCircuit: true };
    if (url.startsWith(api.href))
      return { ...next(url, { ...ctx, format: "module" }), format: "module" };
    return next(url, ctx);
  },
});
after(async () => {
  hook.deregister();
  await pg.close();
});

const load = (name) => import(new URL(name + ".js", api));
const sql = (name) => readFileSync(new URL(name, migrations), "utf8");
const admin = randomUUID(),
  sales = randomUUID(),
  other = randomUUID();
const request = async (path, userId, method = "GET", body, id) => {
  const [route] = path.split("?");
  const handlers = await load("app/api/crm/" + route + "/route");
  const req = new Request("http://localhost/api/crm/" + path, {
    method,
    body: JSON.stringify(body),
  });
  // Deliberately stale cookie role. Authorization must use the database.
  if (userId) req.session = { userId, role: "ADMIN" };
  const res = await handlers[method](req, { params: Promise.resolve({ id }) });
  return { status: res.status, ...(await res.json()) };
};

test("journal, upgrade with existing lead and safe replay of 0028", async () => {
  const { entries } = JSON.parse(sql("meta/_journal.json"));
  for (const { tag } of entries) {
    if (tag === "0028_crm_columns") {
      await pg.exec(
        "insert into leads(full_name) values ('Existing'); alter table leads add column phone text",
      );
    }
    await pg.exec(sql(tag + ".sql"));
  }
  await pg.exec(sql("0028_crm_columns.sql"));
  assert.equal(
    (await pg.query("select full_name from leads")).rows[0].full_name,
    "Existing",
  );
  for (const [id, role] of [
    [admin, "ADMIN"],
    [sales, "SALES"],
    [other, "HR"],
  ]) {
    await pg.query(
      "insert into users(id,name,email,password,role) values ($1,$2,$3,'test',$2)",
      [id, role, role + "@example.test"],
    );
  }
});

test("both wrapper signatures, old nested context and resolved params", async () => {
  const { createProtectedRoute } = await load("lib/middleware");
  const handler = async (req, { params, context }) =>
    Response.json([params.id, (await context.params).id]);
  const req = new Request("http://localhost");
  req.session = { userId: admin };
  for (const route of [
    createProtectedRoute(async () => ({ authorized: true }), handler),
    createProtectedRoute(handler, { policy: () => ({ authorized: true }) }),
  ]) {
    assert.deepEqual(
      await (await route(req, { params: Promise.resolve({ id: 42 }) })).json(),
      [42, 42],
    );
  }
});

test("missing, denied, granted, revoked and deleted accounts", async () => {
  assert.equal((await request("me")).status, 401);
  assert.equal((await request("me", randomUUID())).status, 403);
  assert.equal((await request("me", other)).status, 403);
  await pg.query(
    "insert into crm_user_roles(user_id, role) values ($1,'bda')",
    [other],
  );
  assert.deepEqual((await request("me", other)).data.crmRoles, ["bda"]);
  await pg.query(
    "update crm_user_roles set revoked_at=now() where user_id=$1",
    [other],
  );
  assert.equal((await request("me", other)).status, 403);
  assert.equal((await request("me", sales)).data.user.role, "SALES");
});

test("own lead list, count, detail, call duration, rejected cross-owner changes", async () => {
  const lead = await request("leads", admin, "POST", {
    fullName: "Test",
    phone: "9000000000",
    enquiryCourse: "SQL",
  });
  assert.equal(lead.status, 201, lead.message);
  const id = lead.data.id;
  assert.equal(
    (await request("leads?scope=all", sales)).data.pagination.total,
    0,
  );
  assert.equal(
    (await request("leads/[id]", sales, "GET", undefined, id)).status,
    404,
  );
  assert.equal(
    (await request("leads/[id]/calls", sales, "POST", { duration: 1 }, id))
      .success,
    false,
  );
  assert.equal(
    (
      await request("leads/bulk", sales, "POST", {
        action: "status",
        leadIds: [id],
        status: "lost",
      })
    ).status,
    403,
  );
  await pg.query("update leads set assigned_to_user_id=$1 where id=$2", [
    sales,
    id,
  ]);
  assert.equal(
    (await request("leads?scope=all", sales)).data.pagination.total,
    1,
  );
  const call = await request(
    "leads/[id]/calls",
    sales,
    "POST",
    { duration: 0, outcome: "not_reached" },
    id,
  );
  assert.equal(call.status, 201, call.message);
  assert.equal(call.data.call.duration, 0);
  assert.equal(call.data.updatedStatus, "new");
  assert.equal(
    (await request("leads/[id]/calls", sales, "POST", { duration: -1 }, id))
      .status,
    400,
  );
  const detail = await request("leads/[id]", sales, "GET", undefined, id);
  assert.equal(detail.data.enquiryCourse, "SQL");
  assert.equal(detail.data.timeline.filter((t) => t.type === "call").length, 1);
  assert.equal(
    (await request("leads/[id]", admin, "PATCH", { status: "converted" }, id))
      .status,
    400,
  );
  const bulk = await request("leads/bulk", admin, "POST", {
    action: "status",
    leadIds: [id, randomUUID()],
    status: "lost",
  });
  assert.equal(bulk.status, 409);
  assert.equal(
    (await request("leads/[id]", admin, "GET", undefined, id)).data.status,
    "new",
  );
});

test("counselling mutations, filtered counts and audit failure rollback", async () => {
  const { data: row, message } = await request("counselling", admin, "POST", {
    studentName: "Test",
    sessionDate: "2026-12-18",
  });
  assert.ok(row?.id, message);
  const change = (path, body) =>
    request("counselling/[id]/" + path, admin, "POST", body, row.id);
  assert.equal(
    (await change("reschedule", { newDate: "2026-12-19" })).data.sessionDate,
    "2026-12-19",
  );
  assert.equal(
    (await change("status", { outcome: "completed" })).data.outcome,
    "completed",
  );
  await pg.query(
    "insert into counselling_sessions(counselor_id,student_name,outcome,session_date) values ($1,'Other','enrolled','2026-12-19')",
    [sales],
  );
  const summary = (
    await request("counselling?scope=all&counselorId=" + admin, sales)
  ).data.summary;
  assert.deepEqual(
    [summary.completed, summary.enrolled, summary.total],
    [0, 1, 1],
  );
  await pg.exec(
    "alter table crm_audit_events add constraint force_failure check (action <> 'COUNSELLING_SESSION_DELETED')",
  );
  const remove = () =>
    request("counselling/[id]", admin, "DELETE", undefined, row.id);
  assert.equal((await remove()).success, false);
  assert.equal(
    (await request("counselling/[id]", admin, "GET", undefined, row.id)).status,
    200,
  );
  await pg.exec("alter table crm_audit_events drop constraint force_failure");
  assert.equal((await remove()).data.id, row.id);
});

test("intake retry, disputed contact, single resolution and rollback", async () => {
  const {
    ingestEnquiryService: ingest,
    resolveDuplicateReviewService: resolve,
  } = await load("modules/crm/crm.intake.service");
  const contact = {
    firstName: "Test",
    email: "a@example.test",
    phone: "8000000000",
    message: "Hi",
  };
  const options = { idempotencyKey: randomUUID() };
  const first = await ingest(contact, options);
  assert.equal((await ingest(contact, options)).enquiry.id, first.enquiry.id);
  await assert.rejects(ingest({ ...contact, message: "Changed" }, options));
  const review = await ingest({ ...contact, email: "b@example.test" });
  assert.equal(review.enquiry.leadId, null);
  const separate = await resolve(
    review.reviewId,
    { decision: "confirm_separate" },
    admin,
  );
  assert.notEqual(separate.leadId, first.leadId);
  assert.equal(
    (
      await pg.query("select lead_id from enquiries where id=$1", [
        review.enquiry.id,
      ])
    ).rows[0].lead_id,
    separate.leadId,
  );
  await assert.rejects(
    resolve(review.reviewId, { decision: "confirm_same" }, admin),
  );
  await assert.rejects(
    ingest({ ...contact, phone: "7777777777", email: null }),
  );
  assert.equal(
    (
      await pg.query(
        "select id from leads where normalized_phone='+917777777777'",
      )
    ).rows.length,
    0,
  );
});

test("only one claim succeeds and unrelated staff cannot be assigned", async () => {
  const { claimLeadService } = await load("modules/crm/crm.assignment.service");
  const {
    rows: [team],
  } = await pg.query(
    "insert into sales_teams(name) values ('Test') returning id",
  );
  await pg.query(
    "insert into sales_team_memberships(team_id,user_id,changed_by_user_id) values ($1,$2,$2)",
    [team.id, sales],
  );
  const {
    rows: [lead],
  } = await pg.query(
    "insert into leads(full_name) values ('Unassigned') returning id",
  );
  await assert.rejects(claimLeadService(lead.id, other));
  const attempts = await Promise.allSettled([
    claimLeadService(lead.id, sales),
    claimLeadService(lead.id, sales),
  ]);
  assert.equal(attempts.filter((r) => r.status === "fulfilled").length, 1);
});

test("held endpoints deny managers and unsigned webhooks never post", async () => {
  for (const path of [
    "admissions",
    "installments/collect",
    "payments/generate-link",
    "payments/simulate-webhook",
    "cohorts/reserve",
    "incentives",
    "eod-reports",
  ]) {
    assert.equal((await request(path, admin, "POST", {})).status, 403, path);
  }
  delete process.env.RAZORPAY_WEBHOOK_SECRET;
  assert.equal(
    (await request("webhooks/razorpay", null, "POST", {})).status,
    503,
  );
  const { verifyRazorpayWebhookSignature: verify } = await load("lib/razorpay");
  const signature = createHmac("sha256", "test").update("{}").digest("hex");
  assert.equal(verify({ bodyString: "{}", signature }), false);
  assert.equal(verify({ bodyString: "{}", signature, secret: "test" }), true);
});

test("EOD zero target and IST boundaries", async () => {
  const { calculateEodTargets: targets, calculateAttainment } = await load(
    "modules/crm/crm.eod.service",
  );
  assert.deepEqual(
    [0, 1, 4, 8].map((n) => targets(n).dialTarget),
    [120, 105, 60, 0],
  );
  const score = calculateAttainment({
    actuals: { dials: 0, connects: 30, talkTimeMinutes: 90 },
    targets: targets(8),
  });
  assert.equal(score.targetMet, true);
  assert.equal(score.dialAttainmentPct, null);
  const { getIstDate, isIstBeforeCutoff } = await load("lib/ist");
  assert.equal(getIstDate(new Date("2026-12-17T18:30:00Z")), "2026-12-18");
  assert.equal(isIstBeforeCutoff(new Date("2026-12-18T14:00:00Z")), false);
});

test("callback ownership survives rescheduling and ends on reassignment", async () => {
  const id = (
    await pg.query(
      "select id from leads where full_name='Test' and enquiry_course='SQL'",
    )
  ).rows[0].id;
  const call = await request(
    "leads/[id]/calls",
    sales,
    "POST",
    {
      duration: 15,
      outcome: "callback_requested",
      callbackAt: "2031-05-20T00:01:00+05:30",
    },
    id,
  );
  assert.equal(call.status, 201, call.message);
  const callback = call.data.call.id;
  const taskList = async () =>
    (await request("follow-ups?scope=all", sales)).data;
  assert.equal((await taskList()).counts.totalActive, 1);
  const result = await request(
    "follow-ups/[id]",
    sales,
    "PATCH",
    {
      action: "reschedule",
      newCallbackAt: "2031-05-21T00:01:00+05:30",
    },
    callback,
  );
  assert.equal(result.status, 200, result.message);
  assert.equal(
    (await taskList()).upcoming[0].callbackAt,
    "2031-05-20T18:31:00.000Z",
  );
  await pg.query("update leads set assigned_to_user_id=$1 where id=$2", [
    admin,
    id,
  ]);
  assert.equal((await taskList()).counts.totalActive, 0);
  assert.equal(
    (
      await request(
        "follow-ups/[id]",
        sales,
        "PATCH",
        { action: "complete" },
        callback,
      )
    ).success,
    false,
  );
  assert.equal(
    (
      await request(
        "follow-ups/[id]",
        admin,
        "PATCH",
        { action: "complete" },
        callback,
      )
    ).success,
    true,
  );
});

test("import only counts persisted rows, keeps course and rejects conversion", async () => {
  const result = await request("leads/import", admin, "POST", {
    leads: [
      { fullName: "Rejected", phone: "6000000000", status: "converted" },
      {
        fullName: "Imported",
        phone: "6000000000",
        enquiryCourse: "Java",
        assignedToUserName: "SALES",
      },
      { fullName: "Repeated", phone: "6000000000" },
    ],
  });
  assert.equal(result.status, 201, result.message);
  assert.deepEqual(
    [
      result.data.importedCount,
      result.data.skippedCount,
      result.data.failedCount,
    ],
    [1, 1, 1],
  );
  assert.equal(result.data.importedLeads[0].assignedToUserId, sales);
  assert.equal(result.data.importedLeads[0].enquiryCourse, "Java");
});

test("CSV exact headers win and invalid rows never reserve a phone", async () => {
  const { autoMapHeaders, buildMappedRows } =
    await import("../../crm/src/lib/csvImport.js");
  const fields = [
    { key: "totalAmount", aliases: ["amount"] },
    { key: "amountPaid", label: "Amount Paid" },
  ];
  assert.deepEqual(autoMapHeaders(["Amount Paid"], fields), {
    totalAmount: "",
    amountPaid: "Amount Paid",
  });
  const rows = buildMappedRows(
    [{ p: "9999999999" }, { p: "9999999999", n: "Name" }],
    { phone: "p", name: "n" },
    [{ key: "name", required: true }, { key: "phone" }],
  );
  assert.equal(rows[1].isDuplicate, false);
});

test("recordings require a current manager and a stored key matching the call owner", async () => {
  const { recordingForCall, canManageCalls } =
    await import("@repo/db/call-recordings");
  assert.equal(await canManageCalls({ userId: sales, role: "ADMIN" }), false);
  assert.equal(await canManageCalls({ userId: admin }), true);
  const key = "recordings/" + sales + "/synthetic.mp3";
  const {
    rows: [call],
  } = await pg.query(
    "insert into follow_ups(lead_phone,telecaller_id,duration,recording_url,outcome,contacted_at) values ('9000000000',$1,0,$2,'not_reached',now()) returning id",
    [sales, key],
  );
  assert.equal(await recordingForCall(call.id), key);
  await pg.query("update follow_ups set recording_url=$1 where id=$2", [
    "recordings/" + admin + "/other.mp3",
    call.id,
  ]);
  assert.equal(await recordingForCall(call.id), null);
});

test("New leads and scoped details work before the 0028 rollout", async () => {
  await pg.exec("begin");
  try {
    await pg.exec(`
      alter table leads rename column enquiry_course to saved_course;
      alter table counselling_sessions rename column lead_id to saved_lead_id;
      alter table follow_ups rename column lead_id to saved_lead_id;
      create type legacy_program as enum ('bca', 'not_specified');
      alter table leads add column program_interest legacy_program default 'not_specified';
      create type legacy_stage as enum ('new', 'contacted');
      alter table leads alter column status drop default;
      alter table leads alter column status type legacy_stage using 'contacted'::legacy_stage;
    `);
    const {
      rows: [row],
    } = await pg.query(
      "insert into leads(full_name, status, program_interest) values ('Legacy', 'new', 'bca') returning id",
    );
    const url = "leads?status=new&limit=50&page=1";
    const result = await request(url, admin);
    assert.equal(result.status, 200, result.message);
    assert.equal(result.data.pagination.total, 1);
    assert.equal(result.data.items[0].enquiryCourse, "bca");
    assert.equal((await request(url, sales)).data.pagination.total, 0);
    const detail = await request("leads/[id]", admin, "GET", undefined, row.id);
    assert.equal(detail.status, 200, detail.message);
    assert.equal(detail.data.callsLinked, false);
    assert.equal(detail.data.counsellingLinked, false);
    assert.equal(detail.data.enquiryCourse, "bca");
    assert.equal(
      (await request("leads?status=qualified", admin)).data.pagination.total,
      0,
    );
    await pg.exec(
      "alter table leads rename column saved_course to enquiry_course",
    );
    await pg.query("update leads set enquiry_course='Updated' where id=$1", [
      row.id,
    ]);
    assert.equal(
      (await request(url, admin)).data.items[0].enquiryCourse,
      "Updated",
    );
  } finally {
    await pg.exec("rollback");
  }
});

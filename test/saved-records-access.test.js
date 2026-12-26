"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { isAdminEmail } = require("../lib/admin-access");
const {
  normalizeOwner,
  isSharedOwner,
  canReadSavedRecord,
  canUpdateSavedRecord,
  newSavedRecordOwner
} = require("../lib/saved-records-access");

const admin = { email: "ankitraj.kumar64@gmail.com", isAdmin: true };
const alice = { email: "alice@example.com", isAdmin: false };
const anonymous = { email: "", isAdmin: false };

test("blank and ALL owners are shared", () => {
  assert.equal(normalizeOwner(""), "ALL");
  assert.equal(normalizeOwner(" all "), "ALL");
  assert.equal(isSharedOwner(""), true);
  assert.equal(isSharedOwner("ALL"), true);
});

test("users can read shared and own records, but not another user's private record", () => {
  assert.equal(canReadSavedRecord("ALL", anonymous), true);
  assert.equal(canReadSavedRecord("", anonymous), true);
  assert.equal(canReadSavedRecord("alice@example.com", anonymous), false);
  assert.equal(canReadSavedRecord("alice@example.com", alice), true);
  assert.equal(canReadSavedRecord("bob@example.com", alice), false);
  assert.equal(canReadSavedRecord("ALL", alice), true);
});

test("ordinary users can update only their own private records", () => {
  assert.equal(canUpdateSavedRecord("alice@example.com", alice), true);
  assert.equal(canUpdateSavedRecord("ALL", alice), false);
  assert.equal(canUpdateSavedRecord("", alice), false);
  assert.equal(canUpdateSavedRecord("bob@example.com", alice), false);
  assert.equal(canUpdateSavedRecord("ALL", anonymous), false);
});

test("administrators can read and update every ownership class", () => {
  for (const owner of ["ALL", "", "alice@example.com", "bob@example.com"]) {
    assert.equal(canReadSavedRecord(owner, admin), true);
    assert.equal(canUpdateSavedRecord(owner, admin), true);
  }
});

test("new admin records are shared; regular users' records are private", () => {
  assert.equal(newSavedRecordOwner(admin), "ALL");
  assert.equal(newSavedRecordOwner(alice), "alice@example.com");
  assert.equal(newSavedRecordOwner(anonymous), "ALL");
});

test("Saved Records uses the shared Knowledge Studio administrator list", () => {
  assert.equal(isAdminEmail("ankitraj.kumar64@gmail.com"), true);
  assert.equal(isAdminEmail("rosstriebbiani@gmail.com"), true);
  assert.equal(isAdminEmail("ankit.onlinemeetings@gmail.com"), true);
  assert.equal(isAdminEmail("consult@jupiterastrology108.com"), true);
  assert.equal(isAdminEmail("alice@example.com"), false);
});


const savedRecordsApi = require("../api/saved-records");
const {
  normalizeRecord: normalizeApiRecord,
  normalizeWriteInput: normalizeApiWriteInput,
  assertUpdatePermission,
  getClientIp
} = savedRecordsApi._test;

test("API record normalization preserves owner and calculates update permission", () => {
  const own = normalizeApiRecord({
    id: "26012026123456",
    name: "Test chart",
    dob: "01-Jan-2000",
    owner: " Alice@Example.com "
  }, alice);
  assert.equal(own.id, "26012026123456");
  assert.equal(own.owner, "alice@example.com");
  assert.equal(own.canUpdate, true);

  const shared = normalizeApiRecord({ id: "shared-1", name: "Shared chart", owner: "" }, alice);
  assert.equal(shared.owner, "ALL");
  assert.equal(shared.canUpdate, false);
  assert.throws(() => normalizeApiRecord({ id: "private-unknown", name: "Private chart" }, alice), {
    message: "Saved Records service omitted the ownership field; refusing to expose this record."
  });
});

test("API write normalization accepts only supported record fields", () => {
  const result = normalizeApiWriteInput({
    action: "save",
    name: "Test chart",
    dob: "01-Jan-2000",
    owner: "victim@example.com",
    email: "victim@example.com",
    isAdmin: true
  });
  assert.equal(result.action, "save");
  assert.equal(result.record.name, "Test chart");
  assert.equal(Object.hasOwn(result.record, "owner"), false);
  assert.equal(Object.hasOwn(result.record, "email"), false);
  assert.equal(Object.hasOwn(result.record, "isAdmin"), false);
});

test("API write normalization requires an ID for updates and a name for every save", () => {
  assert.throws(() => normalizeApiWriteInput({ action: "update", name: "Test" }), {
    message: "A saved record ID is required for updates."
  });
  assert.throws(() => normalizeApiWriteInput({ action: "save" }), {
    message: "A name is required to save a Kundali record."
  });
  assert.throws(() => normalizeApiWriteInput({ action: "delete", name: "Test" }), {
    message: "Unsupported Saved Records action."
  });
});


test("API rejects over-length input instead of silently truncating it", () => {
  assert.throws(() => normalizeApiWriteInput({ action: "save", name: "x".repeat(251) }), {
    message: "Name exceeds the maximum length of 250 characters."
  });
  assert.throws(() => normalizeApiWriteInput({ action: "save", name: "Test", desc: "x".repeat(50001) }), {
    message: "Description exceeds the maximum length of 50000 characters."
  });
});

test("API enforces ownership before forwarding an update", () => {
  const listing = { records: [
    { id: "alice-1", name: "Alice private", owner: "alice@example.com" },
    { id: "shared-1", name: "Shared", owner: "ALL" },
    { id: "bob-1", name: "Bob private", owner: "bob@example.com" }
  ] };
  assert.equal(assertUpdatePermission(listing, "alice-1", alice).id, "alice-1");
  assert.throws(() => assertUpdatePermission(listing, "shared-1", alice), {
    message: "You are not permitted to update this saved record."
  });
  assert.throws(() => assertUpdatePermission(listing, "bob-1", alice), {
    message: "You are not permitted to update this saved record."
  });
  assert.throws(() => assertUpdatePermission(listing, "missing", alice), {
    message: "You are not permitted to update this saved record."
  });
  assert.equal(assertUpdatePermission(listing, "bob-1", admin).id, "bob-1");
});

test("anonymous IP metadata uses only the trusted x-real-ip header", () => {
  assert.equal(getClientIp({ headers: { "x-forwarded-for": "203.0.113.9", "x-real-ip": "198.51.100.4" } }), "198.51.100.4");
  assert.equal(getClientIp({ headers: { "x-forwarded-for": "203.0.113.9" } }), "");
});

test("proxy remains disabled unless the Apps Script handler is explicitly enabled", async () => {
  const handler = savedRecordsApi;
  const previous = process.env.SAVED_RECORDS_PROXY_ENABLED;
  delete process.env.SAVED_RECORDS_PROXY_ENABLED;
  const headers = {};
  const res = {
    setHeader(name, value) { headers[name] = value; },
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; }
  };
  await handler({ method: "GET", headers: {} }, res);
  assert.equal(res.statusCode, 503);
  assert.match(res.body.error, /integration is disabled/i);
  if (previous === undefined) delete process.env.SAVED_RECORDS_PROXY_ENABLED;
  else process.env.SAVED_RECORDS_PROXY_ENABLED = previous;
});


test("API rechecks current ownership immediately before forwarding every update", async () => {
  const originalFetch = global.fetch;
  const previousEnabled = process.env.SAVED_RECORDS_PROXY_ENABLED;
  const previousSecret = process.env.SAVED_RECORDS_HMAC_SECRET;
  const operations = [];
  process.env.SAVED_RECORDS_PROXY_ENABLED = "true";
  process.env.SAVED_RECORDS_HMAC_SECRET = "test-secret-that-is-at-least-32-characters-long";
  global.fetch = async (_url, options) => {
    const envelope = JSON.parse(options.body);
    operations.push(envelope.payload.operation);
    const payload = envelope.payload.operation === "list"
      ? { success: true, records: [{ id: "alice-1", name: "Alice", owner: "alice@example.com" }] }
      : { success: true, id: "alice-1", record: { id: "alice-1", name: "Updated Alice", owner: "alice@example.com" } };
    return { ok: true, text: async () => JSON.stringify(payload) };
  };
  const res = {
    status(code) { this.statusCode = code; return this; },
    json(value) { this.body = value; return this; }
  };
  try {
    await savedRecordsApi._test.handlePost({
      body: { action: "update", id: "alice-1", name: "Updated Alice" }
    }, res, alice);
    assert.deepEqual(operations, ["list", "update"]);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.id, "alice-1");
  } finally {
    global.fetch = originalFetch;
    if (previousEnabled === undefined) delete process.env.SAVED_RECORDS_PROXY_ENABLED;
    else process.env.SAVED_RECORDS_PROXY_ENABLED = previousEnabled;
    if (previousSecret === undefined) delete process.env.SAVED_RECORDS_HMAC_SECRET;
    else process.env.SAVED_RECORDS_HMAC_SECRET = previousSecret;
  }
});

test("API blocks an update when the fresh ownership listing no longer permits it", async () => {
  const originalFetch = global.fetch;
  const previousEnabled = process.env.SAVED_RECORDS_PROXY_ENABLED;
  const previousSecret = process.env.SAVED_RECORDS_HMAC_SECRET;
  const operations = [];
  process.env.SAVED_RECORDS_PROXY_ENABLED = "true";
  process.env.SAVED_RECORDS_HMAC_SECRET = "test-secret-that-is-at-least-32-characters-long";
  global.fetch = async (_url, options) => {
    const envelope = JSON.parse(options.body);
    operations.push(envelope.payload.operation);
    return {
      ok: true,
      text: async () => JSON.stringify({
        success: true,
        records: [{ id: "alice-1", name: "Now owned by Bob", owner: "bob@example.com" }]
      })
    };
  };
  try {
    await assert.rejects(
      savedRecordsApi._test.handlePost({
        body: { action: "update", id: "alice-1", name: "Attempted update" }
      }, {
        status() { return this; },
        json(value) { this.body = value; return this; }
      }, alice),
      error => error.statusCode === 403
    );
    assert.deepEqual(operations, ["list"]);
  } finally {
    global.fetch = originalFetch;
    if (previousEnabled === undefined) delete process.env.SAVED_RECORDS_PROXY_ENABLED;
    else process.env.SAVED_RECORDS_PROXY_ENABLED = previousEnabled;
    if (previousSecret === undefined) delete process.env.SAVED_RECORDS_HMAC_SECRET;
    else process.env.SAVED_RECORDS_HMAC_SECRET = previousSecret;
  }
});

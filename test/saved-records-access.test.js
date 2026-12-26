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
  normalizeWriteInput: normalizeApiWriteInput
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

  const shared = normalizeApiRecord({ id: "shared-1", name: "Shared chart" }, alice);
  assert.equal(shared.owner, "ALL");
  assert.equal(shared.canUpdate, false);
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

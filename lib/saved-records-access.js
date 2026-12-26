"use strict";

const { normalizeAdminEmail } = require("./admin-access");

function normalizeOwner(value) {
  const owner = normalizeAdminEmail(value);
  return !owner || owner === "all" ? "ALL" : owner;
}

function isSharedOwner(value) {
  return normalizeOwner(value) === "ALL";
}

function canReadSavedRecord(owner, actor) {
  if (actor && actor.isAdmin === true) return true;
  if (isSharedOwner(owner)) return true;
  const email = normalizeAdminEmail(actor && actor.email);
  return Boolean(email && normalizeOwner(owner) === email);
}

function canUpdateSavedRecord(owner, actor) {
  if (actor && actor.isAdmin === true) return true;
  const email = normalizeAdminEmail(actor && actor.email);
  return Boolean(email && !isSharedOwner(owner) && normalizeOwner(owner) === email);
}

function newSavedRecordOwner(actor) {
  if (actor && actor.isAdmin === true) return "ALL";
  const email = normalizeAdminEmail(actor && actor.email);
  return email || "ALL";
}

module.exports = {
  normalizeOwner,
  isSharedOwner,
  canReadSavedRecord,
  canUpdateSavedRecord,
  newSavedRecordOwner
};

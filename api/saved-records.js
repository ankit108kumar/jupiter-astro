"use strict";

const { createHmac, randomUUID } = require("node:crypto");
const { verifyFirebaseUser } = require("../lib/server-auth");
const { isAdminEmail, normalizeAdminEmail } = require("../lib/admin-access");
const { canReadSavedRecord, canUpdateSavedRecord, normalizeOwner } = require("../lib/saved-records-access");

const DEFAULT_APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbx02wG3xKMKegEYNYMI-pQbmXhnPiielVJbYtPIXs0waU7150qys4Y1psaulXX1U4qx/exec";
const MAX_RESPONSE_BYTES = 4 * 1024 * 1024;
const MAX_REQUEST_BYTES = 80 * 1024;

function fail(res, status, message) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Vary", "Authorization");
  return res.status(status).json({ success: false, error: message });
}

function pick(row, keys) {
  for (const key of keys) {
    if (row && row[key] !== undefined && row[key] !== null && String(row[key]).trim()) {
      return String(row[key]).trim();
    }
  }
  return "";
}

function readOwnerField(row) {
  if (Array.isArray(row)) {
    if (row.length <= 11) {
      const error = new Error("Saved Records service omitted the Column L ownership value.");
      error.statusCode = 502;
      throw error;
    }
    return row[11];
  }
  if (!row || typeof row !== "object") {
    const error = new Error("Saved Records service returned an invalid record.");
    error.statusCode = 502;
    throw error;
  }
  for (const key of ["owner", "Owner", "ownerEmail", "Owner Email"]) {
    if (Object.prototype.hasOwnProperty.call(row, key) && row[key] !== undefined && row[key] !== null) return row[key];
  }
  const error = new Error("Saved Records service omitted the ownership field; refusing to expose this record.");
  error.statusCode = 502;
  throw error;
}

function normalizeRecord(row, actor) {
  const owner = normalizeOwner(readOwnerField(row));
  return {
    id: pick(row, ["id", "ID", "profileId", "Profile ID"]) || "",
    name: pick(row, ["name", "Name", "profileName", "Profile Name"]),
    dob: pick(row, ["dob", "DOB", "dateOfBirth", "Date of Birth"]),
    tob: pick(row, ["tob", "TOB", "timeOfBirth", "Time of Birth"]),
    pob: pick(row, ["pob", "POB", "placeOfBirth", "Place of Birth"]),
    lat: pick(row, ["lat", "latitude", "Latitude"]),
    lon: pick(row, ["lon", "lng", "longitude", "Longitude"]),
    tz: pick(row, ["tz", "timezone", "timeZone", "Timezone"]),
    tags: pick(row, ["tags", "Tags", "tag", "Tag"]),
    desc: pick(row, ["desc", "description", "Description", "notes", "Notes", "remark", "Remarks"]),
    keywords: pick(row, ["keywords", "Keywords"]),
    owner,
    canUpdate: canUpdateSavedRecord(owner, actor)
  };
}

async function getOptionalActor(req) {
  const authorization = String(req.headers && req.headers.authorization || "").trim();
  if (!authorization) return { uid: "", email: "", isAdmin: false };
  if (!/^Bearer\s+[^\s]+$/i.test(authorization)) {
    const error = new Error("Your login session is invalid. Please log in again.");
    error.statusCode = 401;
    throw error;
  }
  const user = await verifyFirebaseUser(req);
  const email = normalizeAdminEmail(user.email);
  return { uid: String(user.uid || ""), email, isAdmin: isAdminEmail(email) };
}

function cleanField(value, maxLength, fieldName) {
  if (value === undefined || value === null) return "";
  const text = String(value).trim();
  if (text.length > maxLength) {
    const error = new Error(fieldName + " exceeds the maximum length of " + maxLength + " characters.");
    error.statusCode = 400;
    throw error;
  }
  return text;
}

function normalizeWriteInput(body) {
  const action = String(body && body.action || "").trim().toLowerCase();
  if (action !== "save" && action !== "update") {
    const error = new Error("Unsupported Saved Records action.");
    error.statusCode = 400;
    throw error;
  }
  const record = {
    name: cleanField(body.name, 250, "Name"),
    dob: cleanField(body.dob, 40, "Date of birth"),
    tob: cleanField(body.tob, 40, "Time of birth"),
    pob: cleanField(body.pob, 300, "Place of birth"),
    lat: cleanField(body.lat, 50, "Latitude"),
    lon: cleanField(body.lon, 50, "Longitude"),
    tz: cleanField(body.tz, 100, "Timezone"),
    tags: cleanField(body.tags, 2000, "Tags"),
    desc: cleanField(body.desc, 50000, "Description")
  };
  if (!record.name) {
    const error = new Error("A name is required to save a Kundali record.");
    error.statusCode = 400;
    throw error;
  }
  if (action === "update") {
    record.id = cleanField(body.id, 80, "Record ID");
    if (!record.id) {
      const error = new Error("A saved record ID is required for updates.");
      error.statusCode = 400;
      throw error;
    }
  }
  return { action, record };
}

function getClientIp(req) {
  // Vercel overwrites x-real-ip at the edge. Do not trust client-controlled
  // x-forwarded-for values for abuse controls.
  return String(req.headers && req.headers["x-real-ip"] || "").trim().slice(0, 80);
}


async function callAppsScript(payload) {
  if (String(process.env.SAVED_RECORDS_PROXY_ENABLED || "").toLowerCase() !== "true") {
    const error = new Error("Saved Records integration is disabled until the matching Apps Script handler is installed.");
    error.statusCode = 503;
    throw error;
  }
  const secret = String(process.env.SAVED_RECORDS_HMAC_SECRET || "");
  if (secret.length < 32) {
    const error = new Error("Saved Records server integration is not configured.");
    error.statusCode = 503;
    throw error;
  }
  const timestamp = String(Date.now());
  const nonce = randomUUID();
  const payloadText = JSON.stringify(payload);
  const signedText = timestamp + "\n" + nonce + "\n" + payloadText;
  const signature = createHmac("sha256", secret).update(signedText, "utf8").digest("hex");
  const envelope = JSON.stringify({ action: "savedRecordsProxy", timestamp, nonce, payload, signature });
  const url = String(process.env.SAVED_RECORDS_APPS_SCRIPT_URL || DEFAULT_APPS_SCRIPT_URL).trim();
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: envelope,
    cache: "no-store",
    redirect: "follow",
    signal: AbortSignal.timeout(25000)
  });
  const raw = await response.text();
  if (Buffer.byteLength(raw, "utf8") > MAX_RESPONSE_BYTES) {
    const error = new Error("Saved Records response exceeds the size limit.");
    error.statusCode = 502;
    throw error;
  }
  let result;
  try { result = JSON.parse(raw); }
  catch (_) {
    const error = new Error("Apps Script returned an unreadable response. Confirm that the signed Saved Records deployment is active.");
    error.statusCode = 502;
    throw error;
  }
  if (!response.ok || !result || result.success !== true) {
    const error = new Error(result && result.error || "Saved Records service rejected the request.");
    error.statusCode = Number(result && result.statusCode) || (response.ok ? 403 : 502);
    throw error;
  }
  return result;
}

async function handleGet(req, res, actor) {
  const result = await callAppsScript({
    operation: "list",
    actor,
    ip: actor.email ? "" : getClientIp(req)
  });
  if (!Array.isArray(result.records)) {
    const error = new Error("Saved Records service returned an unexpected response.");
    error.statusCode = 502;
    throw error;
  }
  const records = result.records
    .map(row => normalizeRecord(row, actor))
    .filter(row => row.name && canReadSavedRecord(row.owner, actor));
  return res.status(200).json({ success: true, records, count: records.length });
}

function assertUpdatePermission(listing, recordId, actor) {
  if (!listing || !Array.isArray(listing.records)) {
    const error = new Error("Saved Records service returned an unexpected ownership listing.");
    error.statusCode = 502;
    throw error;
  }
  const existing = listing.records.map(row => normalizeRecord(row, actor)).find(row => row.id === recordId);
  if (!existing || !canUpdateSavedRecord(existing.owner, actor)) {
    const error = new Error("You are not permitted to update this saved record.");
    error.statusCode = 403;
    throw error;
  }
  return existing;
}

async function handlePost(req, res, actor) {
  let body;
  try {
    body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : (req.body || {});
  } catch (_) {
    const error = new Error("Invalid JSON request body.");
    error.statusCode = 400;
    throw error;
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    const error = new Error("Invalid Saved Records request.");
    error.statusCode = 400;
    throw error;
  }
  if (Buffer.byteLength(JSON.stringify(body), "utf8") > MAX_REQUEST_BYTES) {
    const error = new Error("Saved Records request exceeds the size limit.");
    error.statusCode = 413;
    throw error;
  }
  const { action, record } = normalizeWriteInput(body);
  if (action === "update" && !actor.email) {
    const error = new Error("Please log in to update a saved record.");
    error.statusCode = 401;
    throw error;
  }
  if (action === "update") {
    const listing = await callAppsScript({
      operation: "list",
      actor,
      ip: "",
    });
    assertUpdatePermission(listing, record.id, actor);
  }
  const result = await callAppsScript({
    operation: action,
    actor,
    ip: actor.email ? "" : getClientIp(req),
    record
  });
  const saved = result.record ? normalizeRecord(result.record, actor) : null;
  const savedId = result.id || (saved && saved.id) || "";
  if (action === "save" && (!saved || !savedId || saved.id !== savedId)) {
    const error = new Error("Saved Records service must return the complete saved record, including its ID and explicit owner.");
    error.statusCode = 502;
    throw error;
  }
  return res.status(action === "save" ? 201 : 200).json({
    success: true,
    action,
    record: saved,
    id: savedId
  });
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Vary", "Authorization");
  res.setHeader("X-Content-Type-Options", "nosniff");
  try {
    if (req.method !== "GET" && req.method !== "POST") {
      res.setHeader("Allow", "GET, POST");
      return fail(res, 405, "Method not allowed.");
    }
    const actor = await getOptionalActor(req);
    if (req.method === "GET") return await handleGet(req, res, actor);
    return await handlePost(req, res, actor);
  } catch (error) {
    const status = Number(error && error.statusCode) || 502;
    if (status >= 500) console.error("Saved Records API:", error && error.message);
    return fail(res, status, error.message || "Unable to process Saved Records request.");
  }
};

module.exports._test = { normalizeRecord, normalizeWriteInput, getOptionalActor, readOwnerField, getClientIp, assertUpdatePermission, handlePost };

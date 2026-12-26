"use strict";

// Single source of truth for administrator identities shared by Knowledge
// Studio and Saved Records. Authorization must still verify the Firebase
// identity server-side before consulting this list.
const ADMIN_EMAILS = Object.freeze([
  "ankitraj.kumar64@gmail.com",
  "rosstriebbiani@gmail.com",
  "ankit.onlinemeetings@gmail.com",
  "consult@jupiterastrology108.com"
]);

const ADMIN_EMAIL_SET = new Set(ADMIN_EMAILS);

function normalizeAdminEmail(email) {
  return String(email || "").trim().toLowerCase();
}

function isAdminEmail(email) {
  const normalized = normalizeAdminEmail(email);
  return Boolean(normalized && ADMIN_EMAIL_SET.has(normalized));
}

module.exports = {
  ADMIN_EMAILS,
  normalizeAdminEmail,
  isAdminEmail
};

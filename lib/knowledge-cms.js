"use strict";

const { verifyFirebaseUser } = require("./server-auth");

const CMS_ADMINS = new Set([
  "ankitraj.kumar64@gmail.com",
  "rosstriebbiani@gmail.com",
  "ankit.onlinemeetings@gmail.com",
  "consult@jupiterastrology108.com"
]);

const DATASETS = [
  { id: "bav-transit-results", name: "BAV Transit Results", category: "Transit Analysis", format: "json", path: "public/data/bav-transit-results.json", description: "Score-wise planetary transit interpretations." },
  { id: "divisional-chart-descriptions", name: "Divisional Chart Descriptions", category: "Chart References", format: "json", path: "public/data/divisional-chart-descriptions.json", description: "Descriptions of divisional charts as stored in the source dataset." },
  { id: "house-significations", name: "House Significations", category: "Chart References", format: "json", path: "public/data/house-significations.json", description: "Significations of the twelve houses." },
  { id: "lal-kitab-fundamental-rules", name: "Lal Kitab Fundamental Rules", category: "Lal Kitab", format: "json", path: "public/data/lal-kitab-fundamental-rules.json", description: "Fundamental Lal Kitab planetary placement rules." },
  { id: "lal-kitab-planet-in-house-varshphal", name: "Planet in House — Varshphal (108)", category: "Lal Kitab", format: "json", path: "public/data/lal-kitab-planet-in-house-varshphal.json", description: "Planet-house Varshphal interpretation records." },
  { id: "lal-kitab-planetary-significations", name: "Lal Kitab Planetary Significations", category: "Lal Kitab", format: "json", path: "public/data/lal-kitab-planetary-significations.json", description: "Planetary significations used in Lal Kitab analysis." },
  { id: "lal-kitab-remedies-planet-in-houses", name: "Lal Kitab Remedies — JSON", category: "Lal Kitab", format: "json", path: "public/data/lal-kitab-remedies-planet-in-houses.json", description: "Structured remedies and precautions by planet and house." },
  { id: "lal-kitab-varshphal-house-sign-activation", name: "Varshphal House / Sign Activation", category: "Lal Kitab", format: "json", path: "public/data/lal-kitab-varshphal-house-sign-activation.json", description: "House, sign and age activation reference." },
  { id: "lal-kitab-varshphal-planet-in-houses", name: "Varshphal Planet in Houses", category: "Lal Kitab", format: "json", path: "public/data/lal-kitab-varshphal-planet-in-houses.json", description: "Lal Kitab Varshphal planet-in-house interpretations." },
  { id: "moon-nakshatra-transit-matrix", name: "Moon Nakshatra Transit Matrix", category: "Transit Analysis", format: "json", path: "public/data/moon_nakshatra_transit_matrix.json", description: "Moon transit matrix indexed by birth Nakshatra." },
  { id: "nakshatra-deity-stories", name: "Nakshatra Deity Stories", category: "Nakshatra & Panchang", format: "json", path: "public/data/nakshatra-deity-stories.json", description: "Deity stories and reference material for Nakshatras." },
  { id: "panchang-reference", name: "Panchang Reference", category: "Nakshatra & Panchang", format: "json", path: "public/data/panchang-reference.json", description: "Tithi, Nakshatra, planetary deity and related references." },
  { id: "planet-signification-reference", name: "Planet Signification Reference", category: "Planetary References", format: "json", path: "public/data/planet-signification-reference.json", description: "Planetary significations and good/bad result references." },
  { id: "planet-significations", name: "Planet Significations", category: "Planetary References", format: "json", path: "public/data/planet-significations.json", description: "Planet-wise signification text and emphasized terms." },
  { id: "transit-over-natal-planet-results", name: "Transit over Natal Planet", category: "Transit Analysis", format: "json", path: "public/data/transit-over-natal-planet-results.json", description: "Interpretations for transiting planets over natal planets." },
  { id: "transit-planet-house-results", name: "Transit Planet in Houses", category: "Transit Analysis", format: "json", path: "public/data/transit-planet-house-results.json", description: "House-wise transit interpretations." },
  { id: "lal-kitab-remedies-planet-in-houses-md", name: "Lal Kitab Remedies — Markdown", category: "Lal Kitab", format: "md", path: "public/data/lal-kitab-remedies-planet-in-houses.md", description: "Readable source/reference remedies document." }
];

const DATASET_BY_ID = new Map(DATASETS.map(item => [item.id, item]));

function httpError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

async function requireKnowledgeAdmin(req) {
  const user = await verifyFirebaseUser(req, { requireAuthorizedEmail: false });
  const email = String(user.email || "").trim().toLowerCase();
  if (!CMS_ADMINS.has(email)) {
    throw httpError(403, "This account is not authorized to access Knowledge Studio.");
  }
  return { ...user, email };
}

function getDataset(id) {
  const dataset = DATASET_BY_ID.get(String(id || ""));
  if (!dataset) throw httpError(404, "Unknown knowledge dataset.");
  return dataset;
}

function getGitHubConfig() {
  const token = String(process.env.GITHUB_TOKEN || process.env.GH_TOKEN || "").trim();
  if (!token) throw httpError(503, "Knowledge Studio is not configured: add GITHUB_TOKEN to Vercel environment variables.");
  const repository = String(process.env.GITHUB_REPOSITORY || "ankit108kumar/jupiter-astro").trim();
  const branch = String(process.env.GITHUB_BRANCH || process.env.VERCEL_GIT_COMMIT_REF || "main").trim();
  if (!/^[^/]+\/[^/]+$/.test(repository) || !branch) throw httpError(500, "Invalid GitHub repository configuration.");
  return { token, repository, branch };
}

async function githubRequest(path, options = {}) {
  const config = getGitHubConfig();
  const url = "https://api.github.com/repos/" + config.repository + path;
  const response = await fetch(url, {
    ...options,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: "Bearer " + config.token,
      "X-GitHub-Api-Version": "2022-11-28",
      ...(options.headers || {})
    },
    cache: "no-store"
  });
  const raw = await response.text();
  let data = {};
  try { data = raw ? JSON.parse(raw) : {}; } catch (_) {}
  if (!response.ok) {
    const status = response.status === 404 ? 404 : response.status === 409 || response.status === 422 ? 409 : response.status === 401 || response.status === 403 ? 502 : 502;
    const message = response.status === 409 || response.status === 422
      ? "The file changed on GitHub after it was opened. Reload it before saving."
      : (data.message || "GitHub request failed.");
    throw httpError(status, message);
  }
  return data;
}

function encodedPath(path) {
  return path.split("/").map(encodeURIComponent).join("/");
}

async function readGitHubFile(dataset, ref) {
  const query = new URLSearchParams();
  query.set("ref", ref);
  const data = await githubRequest("/contents/" + encodedPath(dataset.path) + "?" + query.toString());
  if (!data || data.type !== "file" || typeof data.content !== "string") {
    throw httpError(502, "GitHub did not return a readable file.");
  }
  return {
    content: Buffer.from(data.content.replace(/\n/g, ""), "base64").toString("utf8"),
    sha: data.sha,
    htmlUrl: data.html_url || null
  };
}

async function writeGitHubFile(dataset, content, sha, editorEmail, message) {
  const config = getGitHubConfig();
  const safeMessage = String(message || "Update " + dataset.name)
    .replace(/[\r\n]+/g, " ")
    .trim()
    .slice(0, 100);
  const commitMessage = "Knowledge CMS: " + (safeMessage || "Update " + dataset.name) + " (" + editorEmail + ")";
  const data = await githubRequest("/contents/" + encodedPath(dataset.path), {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message: commitMessage,
      content: Buffer.from(content, "utf8").toString("base64"),
      sha,
      branch: config.branch
    })
  });
  return {
    sha: data.content && data.content.sha,
    commitSha: data.commit && data.commit.sha,
    htmlUrl: data.content && data.content.html_url
  };
}

module.exports = {
  CMS_ADMINS,
  DATASETS,
  getDataset,
  requireKnowledgeAdmin,
  httpError,
  readGitHubFile,
  writeGitHubFile,
  githubRequest,
  getGitHubConfig,
  encodedPath
};

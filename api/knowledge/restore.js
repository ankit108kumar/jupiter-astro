"use strict";
const { requireKnowledgeAdmin, getDataset, readGitHubFile, writeGitHubFile, githubRequest } = require("../../lib/knowledge-cms");

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  if (req.method !== "POST") return res.status(405).json({ success: false, error: "Method not allowed." });
  try {
    const admin = await requireKnowledgeAdmin(req);
    const body = req.body || {};
    const dataset = getDataset(body.id);
    if (typeof body.commitSha !== "string" || !/^[a-f0-9]{40}$/i.test(body.commitSha)) return res.status(400).json({ success: false, error: "A valid historical commit is required." });
    const config = require("../../lib/knowledge-cms");
    const branch = String(process.env.GITHUB_BRANCH || "main").trim();
    const historical = await readGitHubFile(dataset, body.commitSha);
    const current = await readGitHubFile(dataset, branch);
    const result = await writeGitHubFile(dataset, historical.content, current.sha, admin.email, "Restore revision " + body.commitSha.slice(0, 7));
    return res.status(200).json({ success: true, message: "Historical content restored as a new commit.", sha: result.sha, commitSha: result.commitSha, htmlUrl: result.htmlUrl });
  } catch (error) {
    return res.status(error.statusCode || 500).json({ success: false, error: error.message || "Unable to restore revision." });
  }
};
"use strict";
const { requireKnowledgeAdmin, getDataset, readGitHubFile } = require("../../lib/knowledge-cms");

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method !== "GET") return res.status(405).json({ success: false, error: "Method not allowed." });
  try {
    await requireKnowledgeAdmin(req);
    const dataset = getDataset(req.query && req.query.id);
    const config = require("../../lib/knowledge-cms");
    const { branch } = { branch: String(process.env.GITHUB_BRANCH || "main").trim() };
    const file = await readGitHubFile(dataset, branch);
    return res.status(200).json({ success: true, dataset: { id: dataset.id, name: dataset.name, category: dataset.category, format: dataset.format, path: dataset.path, description: dataset.description }, content: file.content, sha: file.sha, htmlUrl: file.htmlUrl, branch });
  } catch (error) {
    return res.status(error.statusCode || 500).json({ success: false, error: error.message || "Unable to read dataset." });
  }
};
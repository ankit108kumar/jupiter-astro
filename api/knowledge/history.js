"use strict";
const { requireKnowledgeAdmin, getDataset, githubRequest } = require("../../lib/knowledge-cms");

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  if (req.method !== "GET") return res.status(405).json({ success: false, error: "Method not allowed." });
  try {
    await requireKnowledgeAdmin(req);
    const dataset = getDataset(req.query && req.query.id);
    const branch = String(process.env.GITHUB_BRANCH || "main").trim();
    const commits = await githubRequest("/commits?path=" + encodeURIComponent(dataset.path) + "&sha=" + encodeURIComponent(branch) + "&per_page=30");
    const history = (Array.isArray(commits) ? commits : []).map(item => ({
      sha: item.sha,
      shortSha: String(item.sha || "").slice(0, 7),
      message: item.commit && item.commit.message ? item.commit.message.split("\n")[0] : "Update",
      author: item.commit && item.commit.author && item.commit.author.name || item.author && item.author.login || "Unknown",
      email: item.commit && item.commit.author && item.commit.author.email || "",
      date: item.commit && item.commit.author && item.commit.author.date || null,
      url: item.html_url || null
    }));
    return res.status(200).json({ success: true, history });
  } catch (error) {
    return res.status(error.statusCode || 500).json({ success: false, error: error.message || "Unable to load revision history." });
  }
};
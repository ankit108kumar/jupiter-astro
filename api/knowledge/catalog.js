"use strict";
const { requireKnowledgeAdmin, DATASETS } = require("../../lib/knowledge-cms");

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  if (req.method !== "GET") return res.status(405).json({ success: false, error: "Method not allowed." });
  try {
    await requireKnowledgeAdmin(req);
    return res.status(200).json({
      success: true,
      branch: String(process.env.GITHUB_BRANCH || "main").trim(),
      datasets: DATASETS.map(({ id, name, category, format, path, description }) => ({ id, name, category, format, path, description }))
    });
  } catch (error) {
    return res.status(error.statusCode || 500).json({ success: false, error: error.message || "Unable to load the knowledge catalog." });
  }
};
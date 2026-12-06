"use strict";
const { requireKnowledgeAdmin, getDataset, readGitHubFile, writeGitHubFile } = require("../../lib/knowledge-cms");

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.setHeader("X-Content-Type-Options", "nosniff");
  if (req.method !== "POST") return res.status(405).json({ success: false, error: "Method not allowed." });
  try {
    const admin = await requireKnowledgeAdmin(req);
    const body = req.body || {};
    const dataset = getDataset(body.id);
    if (typeof body.content !== "string") return res.status(400).json({ success: false, error: "File content is required." });
    if (Buffer.byteLength(body.content, "utf8") > 450000) return res.status(413).json({ success: false, error: "This file exceeds the 450 KB CMS editing limit." });
    if (typeof body.sha !== "string" || !/^[a-f0-9]{40}$/i.test(body.sha)) return res.status(400).json({ success: false, error: "Missing or invalid file revision token. Reload the file before saving." });
    if (dataset.format === "json") {
      let parsed;
      try { parsed = JSON.parse(body.content); }
      catch (error) { return res.status(400).json({ success: false, error: "Invalid JSON: " + error.message }); }
      if (parsed === null || typeof parsed !== "object") return res.status(400).json({ success: false, error: "The JSON root must remain an object or array." });
      const current = await readGitHubFile(dataset, String(process.env.GITHUB_BRANCH || "main").trim());
      if (current.sha !== body.sha) return res.status(409).json({ success: false, error: "This file has changed on GitHub since you opened it. Reload it and reapply your edits." });
      let oldParsed;
      try { oldParsed = JSON.parse(current.content); } catch (_) { oldParsed = null; }
      if (Array.isArray(oldParsed) !== Array.isArray(parsed)) return res.status(400).json({ success: false, error: "The JSON root type cannot be changed." });
      const content = JSON.stringify(parsed, null, 2) + "\n";
      const result = await writeGitHubFile(dataset, content, body.sha, admin.email, body.message);
      return res.status(200).json({ success: true, message: "Saved to GitHub.", sha: result.sha, commitSha: result.commitSha, htmlUrl: result.htmlUrl, editor: admin.email });
    }
    const current = await readGitHubFile(dataset, String(process.env.GITHUB_BRANCH || "main").trim());
    if (current.sha !== body.sha) return res.status(409).json({ success: false, error: "This file has changed on GitHub since you opened it. Reload it before saving." });
    const result = await writeGitHubFile(dataset, body.content, body.sha, admin.email, body.message);
    return res.status(200).json({ success: true, message: "Saved to GitHub.", sha: result.sha, commitSha: result.commitSha, htmlUrl: result.htmlUrl, editor: admin.email });
  } catch (error) {
    return res.status(error.statusCode || 500).json({ success: false, error: error.message || "Unable to save dataset." });
  }
};
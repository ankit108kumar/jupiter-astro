"use strict";

const {
  requireKnowledgeAdmin, DATASETS, getDataset, readGitHubFile,
  writeGitHubFile, githubRequest, getGitHubConfig
} = require("../lib/knowledge-cms");


function validateExistingSchema(previous, next, location) {
  const where = location || "root";
  if (previous === null || previous === undefined) return;
  if (Array.isArray(previous)) {
    if (!Array.isArray(next)) throw new Error(where + " must remain an array.");
    const count = Math.min(previous.length, next.length);
    for (let i = 0; i < count; i++) validateExistingSchema(previous[i], next[i], where + "[" + i + "]");
    return;
  }
  if (typeof previous === "object") {
    if (!next || typeof next !== "object" || Array.isArray(next)) throw new Error(where + " must remain an object.");
    for (const key of Object.keys(previous)) {
      if (!Object.prototype.hasOwnProperty.call(next, key)) throw new Error("Existing field " + where + "." + key + " cannot be removed in Knowledge Studio.");
      validateExistingSchema(previous[key], next[key], where + "." + key);
    }
    return;
  }
  if (typeof previous !== typeof next) throw new Error(where + " must retain its original " + typeof previous + " data type.");
}

function replyError(res, error) {
  return res.status(error.statusCode || 500).json({
    success: false,
    error: error.message || "Knowledge Studio request failed."
  });
}

module.exports = async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store, max-age=0");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Vary", "Authorization");

  try {
    const admin = await requireKnowledgeAdmin(req);
    const action = String(req.query && req.query.action || "").trim().toLowerCase();
    // Listing the fixed, server-owned catalog must not depend on GitHub credentials.
    // File reads/writes still require GITHUB_TOKEN inside githubRequest().
    const branch = action === "catalog"
      ? String(process.env.GITHUB_BRANCH || process.env.VERCEL_GIT_COMMIT_REF || "main").trim()
      : getGitHubConfig().branch;

    if (action === "catalog") {
      if (req.method !== "GET") return res.status(405).json({ success:false, error:"Method not allowed." });
      return res.status(200).json({
        success: true,
        branch,
        datasets: DATASETS.map(({ id, name, category, format, path, description }) => ({ id, name, category, format, path, description }))
      });
    }

    if (action === "read") {
      if (req.method !== "GET") return res.status(405).json({ success:false, error:"Method not allowed." });
      const dataset = getDataset(req.query && req.query.id);
      const file = await readGitHubFile(dataset, branch);
      return res.status(200).json({
        success: true,
        dataset: { id:dataset.id, name:dataset.name, category:dataset.category, format:dataset.format, path:dataset.path, description:dataset.description },
        content:file.content, sha:file.sha, htmlUrl:file.htmlUrl, branch
      });
    }

    if (action === "history") {
      if (req.method !== "GET") return res.status(405).json({ success:false, error:"Method not allowed." });
      const dataset = getDataset(req.query && req.query.id);
      const commits = await githubRequest("/commits?path=" + encodeURIComponent(dataset.path) + "&sha=" + encodeURIComponent(branch) + "&per_page=30");
      const history = (Array.isArray(commits) ? commits : []).map(item => {
        const message = item.commit && item.commit.message ? item.commit.message.split("\n")[0] : "Update";
        const editorMatch = message.match(/\(([^()\s]+@[^()\s]+)\)$/);
        const editorEmail = editorMatch ? editorMatch[1].toLowerCase() : "";
        return {
          sha:item.sha,
          shortSha:String(item.sha || "").slice(0,7),
          message,
          author:editorEmail || item.commit && item.commit.author && item.commit.author.name || item.author && item.author.login || "Unknown",
          email:editorEmail || item.commit && item.commit.author && item.commit.author.email || "",
          date:item.commit && item.commit.author && item.commit.author.date || null,
          url:item.html_url || null
        };
      });
      return res.status(200).json({ success:true, history });
    }

    if (action === "save") {
      if (req.method !== "POST") return res.status(405).json({ success:false, error:"Method not allowed." });
      const body = req.body || {};
      const dataset = getDataset(body.id);
      if (typeof body.content !== "string") return res.status(400).json({ success:false, error:"File content is required." });
      if (Buffer.byteLength(body.content, "utf8") > 450000) return res.status(413).json({ success:false, error:"This file exceeds the 450 KB CMS editing limit." });
      if (typeof body.sha !== "string" || !/^[a-f0-9]{40}$/i.test(body.sha)) return res.status(400).json({ success:false, error:"Missing or invalid file revision token. Reload the file before saving." });
      if (dataset.format === "json") {
        let parsed;
        try { parsed = JSON.parse(body.content); }
        catch (error) { return res.status(400).json({ success:false, error:"Invalid JSON: " + error.message }); }
        if (parsed === null || typeof parsed !== "object") return res.status(400).json({ success:false, error:"The JSON root must remain an object or array." });
        const current = await readGitHubFile(dataset, branch);
        if (current.sha !== body.sha) return res.status(409).json({ success:false, error:"This file has changed on GitHub since you opened it. Reload it and reapply your edits." });
        let oldParsed;
        try { oldParsed = JSON.parse(current.content); } catch (_) { oldParsed = null; }
        if (Array.isArray(oldParsed) !== Array.isArray(parsed)) return res.status(400).json({ success:false, error:"The JSON root type cannot be changed." });
        try { validateExistingSchema(oldParsed, parsed, dataset.id); }
        catch (error) { return res.status(400).json({ success:false, error:error.message }); }
        body.content = JSON.stringify(parsed, null, 2) + "\n";
      } else {
        const current = await readGitHubFile(dataset, branch);
        if (current.sha !== body.sha) return res.status(409).json({ success:false, error:"This file has changed on GitHub since you opened it. Reload it before saving." });
      }
      const result = await writeGitHubFile(dataset, body.content, body.sha, admin.email, body.message);
      return res.status(200).json({ success:true, message:"Saved to GitHub.", sha:result.sha, commitSha:result.commitSha, htmlUrl:result.htmlUrl, editor:admin.email });
    }

    if (action === "restore") {
      if (req.method !== "POST") return res.status(405).json({ success:false, error:"Method not allowed." });
      const body = req.body || {};
      const dataset = getDataset(body.id);
      if (typeof body.commitSha !== "string" || !/^[a-f0-9]{40}$/i.test(body.commitSha)) return res.status(400).json({ success:false, error:"A valid historical commit is required." });
      const historical = await readGitHubFile(dataset, body.commitSha);
      const current = await readGitHubFile(dataset, branch);
      const result = await writeGitHubFile(dataset, historical.content, current.sha, admin.email, "Restore revision " + body.commitSha.slice(0,7));
      return res.status(200).json({ success:true, message:"Historical content restored as a new commit.", sha:result.sha, commitSha:result.commitSha, htmlUrl:result.htmlUrl });
    }

    return res.status(400).json({ success:false, error:"Unknown Knowledge Studio action." });
  } catch (error) {
    return replyError(res, error);
  }
};
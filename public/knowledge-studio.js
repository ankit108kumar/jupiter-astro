(function () {
  "use strict";
  const ADMINS = new Set([
    "ankitraj.kumar64@gmail.com",
    "rosstriebbiani@gmail.com",
    "ankit.onlinemeetings@gmail.com",
    "consult@jupiterastrology108.com"
  ]);
  const $ = id => document.getElementById(id);
  const state = { datasets: [], selected: null, content: "", original: "", sha: "", dirty: false, mode: "edit", history: [], user: null, loading: false, recordCollection: null, recordKey: null };
  const els = {
    nav:$("datasetNav"), search:$("datasetSearch"), editor:$("contentEditor"), preview:$("markdownPreview"),
    name:$("fileName"), path:$("filePath"), description:$("fileDescription"), format:$("fileFormat"),
    icon:$("fileIcon"), state:$("fileState"), validation:$("validationMessage"), save:$("saveBtn"),
    reload:$("reloadBtn"), discard:$("discardBtn"), formatBtn:$("formatBtn"), historyBtn:$("historyBtn"),
    previewTab:$("previewTab"), recordsTab:$("recordsTab"), recordEditor:$("recordEditor"), editorHeading:$("editorHeading"), editorHint:$("editorHint"),
    lineCount:$("lineCount"), lastSaved:$("lastSaved"), branch:$("branchLabel"), toast:$("toast"),
    historyModal:$("historyModal"), historyList:$("historyList"), historyTitle:$("historyTitle"),
    historySubtitle:$("historySubtitle")
  };
  let toastTimer;
  function toast(message) {
    els.toast.textContent = message;
    els.toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => els.toast.classList.remove("show"), 3600);
  }
  function message(text, type) {
    els.validation.className = "ks-validation" + (type ? " " + type : "");
    els.validation.lastElementChild.textContent = text;
  }
  function setDirty(dirty) {
    state.dirty = dirty;
    els.save.disabled = !state.selected || !dirty || state.loading;
    els.discard.disabled = !state.selected || !dirty || state.loading;
    els.state.textContent = dirty ? "Unsaved changes" : state.selected ? "Saved version" : "No file selected";
    els.state.style.color = dirty ? "#b47b30" : "#8f8a97";
    if (dirty) message("You have unsaved changes.", "");
  }
  async function token() {
    const user = state.user;
    if (!user || typeof user.getIdToken !== "function") throw new Error("Your sign-in session is unavailable. Please sign in again.");
    return user.getIdToken();
  }
  async function api(url, options) {
    const idToken = await token();
    const response = await fetch(url, {
      ...options,
      headers: { ...(options && options.headers || {}), Authorization: "Bearer " + idToken, ...(options && options.body ? { "Content-Type": "application/json" } : {}) },
      cache: "no-store"
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || data.success === false) throw new Error(data.error || "Request failed (" + response.status + ").");
    return data;
  }
  function escapeHTML(value) {
    return String(value).replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
  }
  function htmlToMarkdown(root) {
    function inline(node) {
      if (node.nodeType === Node.TEXT_NODE) return node.nodeValue.replace(/\\|/g, "\\\\|");
      if (node.nodeType !== Node.ELEMENT_NODE) return "";
      const tag = node.tagName.toLowerCase();
      const inner = Array.from(node.childNodes).map(inline).join("");
      if (tag === "br") return "<br>";
      if (tag === "strong" || tag === "b") return "**" + inner + "**";
      if (tag === "em" || tag === "i") return "*" + inner + "*";
      if (tag === "u") return "<u>" + inner + "</u>";
      if (tag === "code") return "`" + inner + "`";
      if (tag === "a") return inner;
      return inner;
    }
    function block(node) {
      if (node.nodeType === Node.TEXT_NODE) return node.nodeValue.trim() ? node.nodeValue : "";
      if (node.nodeType !== Node.ELEMENT_NODE) return "";
      const tag = node.tagName.toLowerCase();
      if (tag === "table") {
        const rows = Array.from(node.querySelectorAll("tr"));
        if (!rows.length) return "";
        const cells = row => Array.from(row.children).map(cell => inline(cell).replace(/\|/g, "\\\\|").replace(/\r?\n/g, "<br>"));
        const first = cells(rows[0]);
        const output = ["| " + first.join(" | ") + " |", "| " + first.map(() => "---").join(" | ") + " |"];
        rows.slice(1).forEach(row => output.push("| " + cells(row).join(" | ") + " |"));
        return output.join("\n");
      }
      if (tag === "ul" || tag === "ol") {
        return Array.from(node.children).map((li, i) => (tag === "ul" ? "- " : (i + 1) + ". ") + Array.from(li.childNodes).map(child => child.nodeType === Node.ELEMENT_NODE && ["ul","ol"].includes(child.tagName.toLowerCase()) ? block(child) : inline(child)).join("")).join("\n");
      }
      const content = Array.from(node.childNodes).map(child => child.nodeType === Node.ELEMENT_NODE && /^(p|div|h[1-6]|blockquote|ul|ol|table)$/.test(child.tagName.toLowerCase()) ? block(child) : inline(child)).join("");
      if (/^h[1-6]$/.test(tag)) return "#".repeat(Number(tag[1])) + " " + content;
      if (tag === "p" || tag === "div" || tag === "blockquote") return content;
      return content;
    }
    return Array.from(root.children).map(block).filter(Boolean).join("\n\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
  }
  function markdownToHTML(source) {
    const lines = String(source).split(/\r?\n/);
    let html = "", inCode = false, inList = false, inTable = false;
    const inline = text => escapeHTML(text)
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*(.+?)\*/g, "<em>$1</em>")
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/&lt;br\\s*\\/?&gt;/gi, "<br>")
      .replace(/&lt;(https?:\/\/[^&]+)&gt;/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
    for (const line of lines) {
      if (/^\s*```/.test(line)) { if (inList) { html += "</ul>"; inList = false; } if (inTable) { html += "</tbody></table>"; inTable = false; } html += inCode ? "</code></pre>" : "<pre><code>"; inCode = !inCode; continue; }
      if (inCode) { html += inline(line) + "\n"; continue; }
      if (/^\s*\|/.test(line)) {
        if (inList) { html += "</ul>"; inList = false; }
        const cells = line.trim().replace(/^\||\|$/g,"").split("|").map(c => c.trim());
        if (cells.every(c => /^:?-{3,}:?$/.test(c))) continue;
        if (!inTable) { html += "<table><tbody>"; inTable = true; }
        html += "<tr>" + cells.map(c => "<td>" + inline(c) + "</td>").join("") + "</tr>";
        continue;
      } else if (inTable) { html += "</tbody></table>"; inTable = false; }
      const heading = line.match(/^(#{1,6})\s+(.*)$/);
      if (heading) { if (inList) { html += "</ul>"; inList = false; } const n=heading[1].length; html += "<h"+n+">"+inline(heading[2])+"</h"+n+">"; continue; }
      if (/^\s*[-*+]\s+/.test(line)) { if (!inList) { html += "<ul>"; inList = true; } html += "<li>"+inline(line.replace(/^\s*[-*+]\s+/,""))+"</li>"; continue; }
      if (inList) { html += "</ul>"; inList = false; }
      if (!line.trim()) { html += "<div style='height:8px'></div>"; continue; }
      html += "<p>" + inline(line) + "</p>";
    }
    if (inList) html += "</ul>";
    if (inTable) html += "</tbody></table>";
    if (inCode) html += "</code></pre>";
    return html;
  }
  function renderNav() {
    const query = els.search.value.trim().toLowerCase();
    const categories = [...new Set(state.datasets.map(d => d.category))];
    let html = "";
    for (const category of categories) {
      const items = state.datasets.filter(d => d.category === category && (!query || (d.name + " " + d.path + " " + d.description).toLowerCase().includes(query)));
      if (!items.length) continue;
      html += '<div class="ks-category">' + escapeHTML(category) + '</div>';
      for (const d of items) {
        html += '<button type="button" class="ks-dataset' + (state.selected && state.selected.id === d.id ? " active" : "") + '" data-id="' + escapeHTML(d.id) + '"><span class="filetype">' + (d.format === "md" ? "MD" : "{}") + '</span><span class="ds-name">' + escapeHTML(d.name) + '</span></button>';
      }
    }
    els.nav.innerHTML = html || '<div class="ks-loading">No matching datasets.</div>';
  }
  function updateCounts() {
    const text = els.editor.value;
    els.lineCount.textContent = text ? text.split("\n").length + " lines · " + new Blob([text]).size.toLocaleString() + " bytes" : "—";
  }
  function setMode(mode) {
    const isMD = !!(state.selected && state.selected.format === "md");
    if (mode === "source") mode = isMD ? "rich" : "records";
    state.mode = mode;
    document.querySelectorAll(".ks-mode").forEach(b => b.classList.toggle("active", b.dataset.mode === mode));
    const rich = mode === "rich" && isMD;
    const records = mode === "records" && state.selected && state.selected.format === "json";
    els.editor.hidden = true;
    els.preview.hidden = !rich;
    els.recordEditor.hidden = !records;
    const toolbar = $("richToolbar");
    if (toolbar) toolbar.hidden = !rich;
    if (els.recordsTab) els.recordsTab.hidden = !state.selected || state.selected.format !== "json";
    const richTab = $("richTab");
    if (richTab) richTab.hidden = !state.selected || state.selected.format !== "md";
    els.editorHeading.textContent = rich ? "Formatted document editor" : records ? "Structured table editor" : "Select a document";
    els.editorHint.textContent = rich ? "Edit the document directly · select text and use formatting controls or keyboard shortcuts" : records ? "Edit structured records while preserving the original JSON schema" : "Choose a document from the library";
    if (rich) els.preview.innerHTML = markdownToHTML(els.editor.value);
    if (records) renderRecordEditor();
  }

  function getAtPath(root, path) {
    return path.reduce((value, key) => value == null ? undefined : value[key], root);
  }
  function recordCollections(root) {
    if (Array.isArray(root)) return [{ path: [], label: "Root records", value: root }];
    if (!root || typeof root !== "object") return [];
    return Object.entries(root).filter(([, value]) => value && typeof value === "object")
      .map(([key, value]) => ({ path: [key], label: key, value }));
  }
  function recordKeyToken(key) { return encodeURIComponent(JSON.stringify(key)); }
  function renderRecordEditor() {
    if (!state.selected || state.selected.format !== "json") return;
    let root;
    try { root = JSON.parse(els.editor.value); }
    catch (_) { els.recordEditor.innerHTML = '<div class="ks-record-empty">Fix the JSON syntax in Source before using the Records editor.</div>'; return; }
    const collections = recordCollections(root);
    if (!collections.length) { els.recordEditor.innerHTML = '<div class="ks-record-empty">This JSON document has no top-level record collection. Use Source to edit its fields directly.</div>'; return; }
    let selected = collections.find(item => JSON.stringify(item.path) === JSON.stringify(state.recordCollection)) || collections[0];
    state.recordCollection = selected.path;
    const entries = Array.isArray(selected.value)
      ? selected.value.map((value, index) => ({ key:index, label:"Record " + (index + 1), value }))
      : Object.entries(selected.value).map(([key, value]) => ({ key, label:key, value }));
    if (!entries.length) state.recordKey = null;
    else if (!entries.some(item => String(item.key) === String(state.recordKey))) state.recordKey = entries[0].key;
    const selectedEntry = entries.find(item => String(item.key) === String(state.recordKey));
    const collectionOptions = collections.map(item => '<option value="' + recordKeyToken(item.path) + '"' + (JSON.stringify(item.path) === JSON.stringify(selected.path) ? ' selected' : '') + '>' + escapeHTML(item.label) + ' · ' + (Array.isArray(item.value) ? item.value.length : Object.keys(item.value).length) + '</option>').join("");
    const recordOptions = entries.map(item => '<option value="' + recordKeyToken(item.key) + '"' + (selectedEntry && String(item.key) === String(selectedEntry.key) ? ' selected' : '') + '>' + escapeHTML(item.label) + '</option>').join("");
    let fields = "";
    if (selectedEntry) {
      const value = selectedEntry.value;
      if (value && typeof value === "object" && !Array.isArray(value)) {
        fields = Object.entries(value).map(([key, field]) => {
          const label = '<label class="ks-record-field"><span>' + escapeHTML(key) + '</span>';
          if (typeof field === "boolean") return label + '<span class="ks-record-bool"><input type="checkbox" data-record-field="' + escapeHTML(key) + '"' + (field ? ' checked' : '') + '> ' + (field ? 'True' : 'False') + '</span></label>';
          if (field !== null && typeof field === "object") return label + '<textarea data-record-field="' + escapeHTML(key) + '" data-record-json="true" spellcheck="false">' + escapeHTML(JSON.stringify(field, null, 2)) + '</textarea></label>';
          if (typeof field === "string" && field.length > 130) return label + '<textarea data-record-field="' + escapeHTML(key) + '">' + escapeHTML(field) + '</textarea></label>';
          return label + '<input type="' + (typeof field === "number" ? "number" : "text") + '" data-record-field="' + escapeHTML(key) + '" value="' + escapeHTML(field == null ? "" : field) + '"' + (typeof field === "number" ? ' step="any"' : '') + '></label>';
        }).join("");
      } else {
        fields = '<label class="ks-record-field"><span>Value</span><textarea data-record-value="true" data-record-json="' + (typeof value === "object" ? "true" : "false") + '">' + escapeHTML(typeof value === "string" ? value : JSON.stringify(value, null, 2)) + '</textarea></label>';
      }
    }
    els.recordEditor.innerHTML = '<div class="ks-record-toolbar"><label>Collection<select id="ksCollectionSelect">' + collectionOptions + '</select></label><label>Record<select id="ksRecordSelect"' + (!entries.length ? ' disabled' : '') + '>' + recordOptions + '</select></label><div class="ks-record-actions"><button type="button" class="ks-btn ks-btn-quiet" id="ksAddRecord">＋ Add record</button><button type="button" class="ks-btn ks-btn-danger-quiet" id="ksDeleteRecord"' + (!selectedEntry ? ' disabled' : '') + '>Delete</button></div></div>' +
      (selectedEntry ? '<div class="ks-record-form-head"><strong>Edit record</strong><span>Changes are applied to the document only when you click Apply record changes.</span></div><div class="ks-record-fields">' + fields + '</div><div class="ks-record-form-foot"><button type="button" class="ks-btn ks-btn-primary" id="ksApplyRecord">Apply record changes</button></div>' : '<div class="ks-record-empty">This collection is empty. Add a record to begin.</div>');
    const collectionSelect = $("ksCollectionSelect");
    collectionSelect.addEventListener("change", () => { state.recordCollection = JSON.parse(decodeURIComponent(collectionSelect.value)); state.recordKey = null; renderRecordEditor(); });
    const recordSelect = $("ksRecordSelect");
    if (recordSelect) recordSelect.addEventListener("change", () => { state.recordKey = JSON.parse(decodeURIComponent(recordSelect.value)); renderRecordEditor(); });
    $("ksAddRecord").addEventListener("click", () => {
      const doc = JSON.parse(els.editor.value);
      const collection = getAtPath(doc, state.recordCollection);
      let key;
      if (Array.isArray(collection)) { key = collection.length; collection.push({}); }
      else { let n = 1; while (Object.prototype.hasOwnProperty.call(collection, "newRecord" + n)) n++; key = "newRecord" + n; collection[key] = {}; }
      writeRecordDocument(doc);
      state.recordKey = key;
      renderRecordEditor();
    });
    const deleteButton = $("ksDeleteRecord");
    if (deleteButton) deleteButton.addEventListener("click", () => {
      if (!confirm("Delete this record from the JSON document?")) return;
      const doc = JSON.parse(els.editor.value);
      const collection = getAtPath(doc, state.recordCollection);
      if (Array.isArray(collection)) collection.splice(Number(state.recordKey), 1);
      else delete collection[state.recordKey];
      state.recordKey = null;
      writeRecordDocument(doc);
      renderRecordEditor();
    });
    const applyButton = $("ksApplyRecord");
    if (applyButton) applyButton.addEventListener("click", () => {
      const doc = JSON.parse(els.editor.value);
      const collection = getAtPath(doc, state.recordCollection);
      const record = Array.isArray(collection) ? collection[Number(state.recordKey)] : collection[state.recordKey];
      const form = els.recordEditor;
      try {
        if (record && typeof record === "object" && !Array.isArray(record)) {
          form.querySelectorAll("[data-record-field]").forEach(control => {
            const key = control.dataset.recordField;
            if (control.type === "checkbox") record[key] = control.checked;
            else if (control.dataset.recordJson === "true") record[key] = JSON.parse(control.value);
            else if (typeof record[key] === "number") {
              const number = Number(control.value);
              if (!Number.isFinite(number)) throw new Error("Enter a valid number for " + key + ".");
              record[key] = number;
            } else record[key] = control.value;
          });
        } else {
        const control = form.querySelector("[data-record-value]");
        if (control) {
          if (control.dataset.recordJson === "true") {
            try { const value = JSON.parse(control.value); if (Array.isArray(collection)) collection[Number(state.recordKey)] = value; else collection[state.recordKey] = value; }
            catch (error) { toast("Invalid JSON value: " + error.message); return; }
          } else if (Array.isArray(collection)) collection[Number(state.recordKey)] = control.value;
          else collection[state.recordKey] = control.value;
        }
        }
      } catch (error) { toast("Record validation failed: " + error.message); return; }
      writeRecordDocument(doc);
      toast("Record changes applied to the document. Save changes to commit them.");
    });
  }
  function writeRecordDocument(doc) {
    els.editor.value = JSON.stringify(doc, null, 2) + "\n";
    state.dirty = els.editor.value !== state.original;
    setDirty(state.dirty);
    updateCounts();
  }

  async function loadDataset(id, force) {
    const dataset = state.datasets.find(d => d.id === id);
    if (!dataset) return;
    if (state.dirty && !force && !confirm("Discard your unsaved changes and open another dataset?")) return;
    state.selected = dataset;
    state.loading = true;
    renderNav();
    els.name.textContent = dataset.name;
    els.path.textContent = dataset.path;
    els.description.textContent = dataset.description;
    els.format.textContent = dataset.format.toUpperCase();
    els.icon.textContent = dataset.format === "md" ? "MD" : "{ }";
    els.editor.disabled = true;
    els.editor.value = "Loading file from GitHub…";
    els.reload.disabled = true; els.formatBtn.disabled = true; els.save.disabled = true; els.historyBtn.disabled = true;
    els.branch.textContent = "Loading…";
    message("Loading the latest committed version…", "");
    try {
      const data = await api("/api/knowledge?action=read&id=" + encodeURIComponent(id));
      state.content = data.content;
      state.original = data.content;
      state.sha = data.sha;
      state.dirty = false;
      els.editor.value = data.content;
      els.editor.disabled = false;
      els.branch.textContent = data.branch || "main";
      els.lastSaved.textContent = "Latest version loaded from GitHub";
      els.state.textContent = "Saved version";
      els.state.style.color = "#8f8a97";
      els.reload.disabled = false; els.formatBtn.disabled = dataset.format !== "json"; els.historyBtn.disabled = false; els.previewTab.disabled = dataset.format !== "md"; els.recordsTab.disabled = dataset.format !== "json"; state.recordCollection = null; state.recordKey = null;
      message("Loaded successfully. Edits are not live until saved and deployed.", "ok");
      updateCounts();
      setMode(dataset.format === "md" ? "rich" : "records");
      setDirty(false);
    } catch (error) {
      els.editor.value = "";
      message(error.message, "error");
      toast(error.message);
    } finally {
      state.loading = false;
    }
  }
  async function loadLibrary() {
    try {
      // The registry is intentionally fixed in the server API. The public index
      // supplies metadata only; it never grants access to arbitrary repository paths.
      const response = await api("/api/knowledge?action=catalog");
      state.datasets = response.datasets;
      els.branch.textContent = response.branch || "main";
      renderNav();
      const first = state.datasets[0];
      if (first) loadDataset(first.id, true);
    } catch (error) {
      message(error.message, "error");
      els.nav.innerHTML = '<div class="ks-loading">Unable to load the library: ' + escapeHTML(error.message) + '</div>';
      toast(error.message);
    }
  }
  function validate() {
    if (!state.selected) return { valid:false, message:"Select a dataset first." };
    if (state.selected.format === "md") return { valid:true, message:"Markdown text is ready to save." };
    try {
      const parsed = JSON.parse(els.editor.value);
      if (!parsed || typeof parsed !== "object") throw new Error("The JSON root must be an object or array.");
      return { valid:true, message:"Valid JSON · " + (Array.isArray(parsed) ? parsed.length + " top-level items" : Object.keys(parsed).length + " top-level keys") };
    } catch (error) { return { valid:false, message:error.message }; }
  }
  async function save() {
    if (!state.selected || !state.dirty || state.loading) return;
    const result = validate();
    if (!result.valid) { message("Cannot save: " + result.message, "error"); toast("Fix the validation error before saving."); return; }
    if (!confirm("Save changes to " + state.selected.path + " on GitHub? This creates a permanent revision.")) return;
    state.loading = true; els.save.disabled = true; els.reload.disabled = true;
    message("Saving a new GitHub revision…", "");
    try {
      const data = await api("/api/knowledge?action=save", { method:"POST", body:JSON.stringify({ id:state.selected.id, content:els.editor.value, sha:state.sha, message:"Updated through Knowledge Studio" }) });
      state.sha = data.sha;
      state.content = els.editor.value;
      state.original = els.editor.value;
      setDirty(false);
      els.lastSaved.textContent = "Saved to GitHub · " + new Date().toLocaleString();
      message("Saved successfully. Vercel deployment may take a short time.", "ok");
      toast("Saved to GitHub. Revision " + String(data.commitSha || "").slice(0,7));
    } catch (error) {
      message(error.message, "error");
      toast(error.message);
    } finally {
      state.loading = false;
      els.reload.disabled = false;
      els.save.disabled = !state.dirty;
    }
  }
  async function loadHistory() {
    if (!state.selected) return;
    els.historyTitle.textContent = "Revision history";
    els.historySubtitle.textContent = state.selected.name + " · " + state.selected.path;
    els.historyModal.hidden = false;
    els.historyList.innerHTML = '<div class="ks-loading">Loading revisions…</div>';
    try {
      const data = await api("/api/knowledge?action=history&id=" + encodeURIComponent(state.selected.id));
      state.history = data.history || [];
      if (!state.history.length) { els.historyList.innerHTML = '<div class="ks-loading">No revisions found.</div>'; return; }
      els.historyList.innerHTML = state.history.map(item => '<div class="ks-history-item"><span class="ks-history-mark">↶</span><div class="ks-history-detail"><strong>' + escapeHTML(item.message) + '</strong><small>' + escapeHTML(item.author) + (item.email ? " · " + escapeHTML(item.email) : "") + ' · ' + escapeHTML(item.date ? new Date(item.date).toLocaleString() : "Date unavailable") + ' · ' + escapeHTML(item.shortSha) + '</small></div><button class="ks-restore-btn" data-commit="' + escapeHTML(item.sha) + '">Restore</button></div>').join("");
    } catch (error) {
      els.historyList.innerHTML = '<div class="ks-loading">' + escapeHTML(error.message) + '</div>';
    }
  }
  async function restore(commitSha) {
    if (!state.selected) return;
    if (!confirm("Restore this historical version? The current file will be preserved in Git history, and restoration will create a new commit.")) return;
    try {
      const data = await api("/api/knowledge?action=restore", { method:"POST", body:JSON.stringify({ id:state.selected.id, commitSha }) });
      els.historyModal.hidden = true;
      toast("Historical version restored. Reloading file…");
      await loadDataset(state.selected.id, true);
      message(data.message, "ok");
    } catch (error) { toast(error.message); }
  }
  function formatJSON() {
    try { els.editor.value = JSON.stringify(JSON.parse(els.editor.value), null, 2) + "\n"; state.dirty = els.editor.value !== state.original; setDirty(state.dirty); updateCounts(); message("JSON formatted successfully.", "ok"); }
    catch (error) { message("Cannot format invalid JSON: " + error.message, "error"); }
  }
  els.nav.addEventListener("click", event => { const button = event.target.closest("[data-id]"); if (button) loadDataset(button.dataset.id, false); });
  els.search.addEventListener("input", renderNav);
  els.editor.addEventListener("input", () => {
    state.dirty = els.editor.value !== state.original;
    setDirty(state.dirty); updateCounts();
    if (state.mode === "records") renderRecordEditor();
  });
  els.preview.addEventListener("input", () => {
    if (!state.selected || state.selected.format !== "md") return;
    els.editor.value = htmlToMarkdown(els.preview);
    state.dirty = els.editor.value !== state.original;
    setDirty(state.dirty); updateCounts();
  });
  $("richToolbar").addEventListener("mousedown", event => {
    if (event.target.closest("button")) event.preventDefault();
  });
  $("richToolbar").addEventListener("click", event => {
    const button = event.target.closest("[data-command]");
    if (!button) return;
    els.preview.focus();
    const command = button.dataset.command;
    document.execCommand(command, false, button.dataset.value || null);
    els.preview.dispatchEvent(new Event("input", { bubbles:true }));
  });
  document.querySelectorAll(".ks-mode").forEach(button => button.addEventListener("click", () => setMode(button.dataset.mode)));
  els.save.addEventListener("click", save);
  els.reload.addEventListener("click", () => state.selected && loadDataset(state.selected.id, false));
  els.discard.addEventListener("click", () => { if (!state.selected || !confirm("Discard all unsaved edits?")) return; els.editor.value = state.original; setDirty(false); updateCounts(); message("Unsaved changes discarded.", "ok"); });
  els.formatBtn.addEventListener("click", formatJSON);
  els.historyBtn.addEventListener("click", loadHistory);
  $("closeHistory").addEventListener("click", () => els.historyModal.hidden = true);
  els.historyModal.addEventListener("click", e => { if (e.target === els.historyModal) els.historyModal.hidden = true; });
  els.historyList.addEventListener("click", e => { const button = e.target.closest("[data-commit]"); if (button) restore(button.dataset.commit); });
  window.addEventListener("beforeunload", e => { if (state.dirty) { e.preventDefault(); e.returnValue = ""; } });
  function deny(messageText) {
    document.body.innerHTML = '<main style="min-height:100vh;display:grid;place-items:center;padding:24px;font-family:DM Sans,sans-serif;background:#f7f6fa;color:#302d3b"><section style="max-width:460px;text-align:center;background:white;border:1px solid #ebe8ef;border-radius:18px;padding:34px;box-shadow:0 12px 38px #302d3b12"><div style="font-size:30px;color:#b7792b">✦</div><h1 style="font:800 23px Manrope,sans-serif">Knowledge Studio</h1><p style="color:#858294;line-height:1.6">' + escapeHTML(messageText) + '</p><a style="display:inline-block;margin-top:10px;color:#986a2c" href="/8a9K79m85R0t2B7x6C7p48n8V16d0J85.html">Return to Jupiter Astro</a></section></main>';
  }
  let authStarted = false;
  let authResolved = false;
  let lastHandledUid = null;
  async function handleAuthUser(user) {
    if (authResolved && (user && user.uid) === lastHandledUid) return;
    authResolved = true;
    lastHandledUid = user ? user.uid : null;
    state.user = user || null;
    if (!user) { deny("Please sign in to your Jupiter Astro account to continue."); return; }
    const email = String(user.email || "").trim().toLowerCase();
    if (!ADMINS.has(email)) { deny("This account does not have Knowledge Studio administrator access."); return; }
    $("userEmail").textContent = email;
    $("userAvatar").textContent = email.charAt(0).toUpperCase();
    try {
      await user.getIdToken();
      await loadLibrary();
    } catch (error) {
      message(error.message || "Unable to initialize Knowledge Studio.", "error");
      els.nav.innerHTML = '<div class="ks-loading">Unable to initialize: ' + escapeHTML(error.message || "Authentication failed") + '</div>';
      toast(error.message || "Authentication initialization failed.");
    }
  }
  function initAuth() {
    if (authStarted) return;
    const authApi = window.__knowledgeAuth;
    if (!authApi || !authApi.auth) return;
    authStarted = true;
    authApi.onAuthStateChanged(authApi.auth, user => {
      handleAuthUser(user).catch(error => {
        message(error.message || "Authentication state error.", "error");
        els.nav.innerHTML = '<div class="ks-loading">Authentication error: ' + escapeHTML(error.message || "Unknown error") + '</div>';
      });
    }, error => {
      const detail = error && error.message ? error.message : "Firebase could not restore the sign-in session.";
      deny(detail);
    });
    // Explicitly wait for Firebase's initial persisted-session restoration.
    // This avoids leaving the UI at "Verifying admin…" if the first auth-state
    // callback is delayed while the browser restores its session.
    if (typeof authApi.auth.authStateReady === "function") {
      authApi.auth.authStateReady().then(() => {
        if (!authResolved) return handleAuthUser(authApi.auth.currentUser);
      }).catch(error => {
        const detail = error && error.message ? error.message : "Unable to restore Firebase sign-in.";
        message(detail, "error");
        els.nav.innerHTML = '<div class="ks-loading">Authentication error: ' + escapeHTML(detail) + '</div>';
      });
    }
  }
  window.addEventListener("knowledge-auth-ready", initAuth);
  initAuth();
})();
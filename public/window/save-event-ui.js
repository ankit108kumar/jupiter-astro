/* Save Event popup — presentation only; deliberately has no persistence. */
(function () {
  "use strict";
  if (window.__JA_SAVE_EVENT_UI_INITIALIZED__) return;
  window.__JA_SAVE_EVENT_UI_INITIALIZED__ = true;

  var popup = null;
  var listPopup = null;
  var lastListTrigger = null;
  var lastTrigger = null;
  var authUser = null;
  var authResolved = false;

  function isPrashnaContext(trigger) {
    var title = String(trigger && trigger.getAttribute("data-chart-title") || "");
    var activeInput = window.state && window.state.last && window.state.last.input;
    var activeName = String(activeInput && (activeInput.name || activeInput.chartType || activeInput.type) || "");
    return /prashna/i.test(title) || /prashna/i.test(activeName) ||
      !!(activeInput && (activeInput.isPrashna === true || activeInput.isPrashnaChart === true));
  }

  function isAuthenticated() {
    return authResolved && !!authUser;
  }

  function syncButtonVisibility(user) {
    if (arguments.length) {
      authUser = user || null;
      authResolved = true;
    }
    document.querySelectorAll("[data-ja-save-event], [data-ja-events-list]").forEach(function (button) {
      button.hidden = !isAuthenticated() || isPrashnaContext(button);
      if (button.hidden) button.setAttribute("aria-expanded", "false");
    });
    if (!isAuthenticated()) { if (popup && !popup.hidden) closePopup(); if (listPopup && !listPopup.hidden) closeListPopup(); }
  }

  function ensurePopup() {
    if (popup && popup.isConnected) return popup;
    popup = document.createElement("section");
    popup.className = "ja-event-popup";
    popup.id = "ja-save-event-popup";
    popup.hidden = true;
    popup.setAttribute("role", "dialog");
    popup.setAttribute("aria-modal", "false");
    popup.setAttribute("aria-labelledby", "ja-event-popup-title");
    popup.innerHTML = [
      '<header class="ja-event-popup-head" data-ja-event-drag-handle>',
        '<div class="ja-event-popup-heading">',
          '<h3 id="ja-event-popup-title">Save event</h3>',
          '<p>Record an event at the selected calculation time.</p>',
        '</div>',
        '<button type="button" class="ja-event-popup-close" data-ja-event-close aria-label="Close">×</button>',
      '</header>',
      '<div class="ja-event-popup-body">',
        '<div class="ja-event-popup-field">',
          '<label for="ja-event-title">Event title</label>',
          '<input id="ja-event-title" type="text" maxlength="120" placeholder="e.g. Appointment, marriage, relocation">',
        '</div>',
        '<div class="ja-event-popup-field">',
          '<label for="ja-event-category">Event category</label>',
          '<select id="ja-event-category">',
            '<option value="">Select category</option>',
            '<option>Career</option><option>Education</option><option>Marriage / Relationship</option>',
            '<option>Family</option><option>Finance</option><option>Property</option>',
            '<option>Health</option><option>Travel / Relocation</option><option>Other</option>',
          '</select>',
        '</div>',
        '<div class="ja-event-popup-field">',
          '<label for="ja-event-timestamp">Selected calculation timestamp</label>',
          '<input id="ja-event-timestamp" type="text" readonly placeholder="Timestamp unavailable">',
        '</div>',
        '<div class="ja-event-popup-field">',
          '<label>Active chart context</label>',
          '<div class="ja-event-popup-context" data-ja-event-chart-context>Current workspace chart</div>',
        '</div>',
        '<div class="ja-event-popup-field">',
          '<label for="ja-event-description">Description / notes</label>',
          '<textarea id="ja-event-description" maxlength="5000" placeholder="Add details about what happened..."></textarea>',
        '</div>',
        '<div class="ja-event-popup-foot">',
          '<small>UI preview only · Event saving is not connected.</small>',
          '<button type="button" class="ja-event-popup-done" data-ja-event-close>Close</button>',
        '</div>',
      '</div>'
    ].join("");
    document.body.appendChild(popup);

    popup.addEventListener("click", function (event) {
      if (event.target.closest("[data-ja-event-close]")) closePopup();
    });
    bindDragging(popup);
    return popup;
  }


  function ensureListPopup() {
    if (listPopup && listPopup.isConnected) return listPopup;
    listPopup = document.createElement("section");
    listPopup.className = "ja-event-popup ja-events-list-popup";
    listPopup.id = "ja-events-list-popup";
    listPopup.hidden = true;
    listPopup.setAttribute("role", "dialog");
    listPopup.setAttribute("aria-modal", "false");
    listPopup.setAttribute("aria-labelledby", "ja-events-list-title");
    listPopup.innerHTML = [
      '<header class="ja-event-popup-head" data-ja-event-list-drag-handle>',
        '<div class="ja-event-popup-heading"><h3 id="ja-events-list-title">Events list</h3>',
        '<p>Saved calculation events</p></div>',
        '<button type="button" class="ja-event-popup-close" data-ja-event-list-close aria-label="Close">×</button>',
      '</header>',
      '<div class="ja-event-popup-body">',
        '<div class="ja-events-list-items" data-ja-events-list-items>',
          '<div class="ja-events-empty"><span aria-hidden="true">◷</span><strong>No events saved yet</strong>',
          '<p>Event storage is not connected in this UI-only phase.</p></div>',
        '</div>',
        '<div class="ja-event-popup-foot"><small>UI preview only · Event storage is not connected.</small>',
        '<button type="button" class="ja-event-popup-done" data-ja-event-list-close>Close</button></div>',
      '</div>',
      '<template data-ja-event-row-template><div class="ja-events-list-row">',
        '<button type="button" class="ja-events-list-open" data-ja-event-open></button>',
        '<div class="ja-events-list-actions"><button type="button" data-ja-event-edit>Edit</button>',
        '<button type="button" data-ja-event-delete>Delete</button></div>',
      '</div></template>'
    ].join("");
    document.body.appendChild(listPopup);
    listPopup.addEventListener("click", function(event) {
      if (event.target.closest("[data-ja-event-list-close]")) closeListPopup();
      // Row actions are intentionally visual-only until event storage is implemented.
    });
    bindDragging(listPopup, "[data-ja-event-list-drag-handle]");
    return listPopup;
  }

  function openListPopup(trigger) {
    // Keep the workspace popups mutually exclusive.
    closePopup();
    var el = ensureListPopup();
    lastListTrigger = trigger;
    el.hidden = false;
    trigger.setAttribute("aria-expanded", "true");
    el.style.left = "50%"; el.style.top = "50%"; el.style.transform = "translate(-50%, -50%)";
    var closeButton = el.querySelector("[data-ja-event-list-close]");
    if (closeButton) closeButton.focus({ preventScroll: true });
  }

  function closeListPopup() {
    if (!listPopup || listPopup.hidden) return;
    listPopup.hidden = true;
    if (lastListTrigger && lastListTrigger.isConnected) {
      lastListTrigger.setAttribute("aria-expanded", "false");
      lastListTrigger.focus({ preventScroll: true });
    }
    lastListTrigger = null;
  }

  function formatTimestamp(value) {
    var ms = Number(value);
    if (!Number.isFinite(ms) || ms <= 0) return "";
    var date = new Date(ms);
    if (Number.isNaN(date.getTime())) return "";
    var pad = function (n) { return String(n).padStart(2, "0"); };
    return pad(date.getDate()) + "/" + pad(date.getMonth() + 1) + "/" + date.getFullYear() +
      " " + pad(date.getHours()) + ":" + pad(date.getMinutes()) + ":" + pad(date.getSeconds());
  }

  function openPopup(trigger) {
    // Opening Save event first closes the Events list, if it is open.
    closeListPopup();
    var el = ensurePopup();
    lastTrigger = trigger;
    var timestamp = el.querySelector("#ja-event-timestamp");
    var context = el.querySelector("[data-ja-event-chart-context]");
    timestamp.value = formatTimestamp(trigger.getAttribute("data-eval-ms"));
    if (!timestamp.value) timestamp.value = "Not available for this workspace state";
    context.textContent = trigger.getAttribute("data-chart-title") || "Current workspace chart";
    el.hidden = false;
    trigger.setAttribute("aria-expanded", "true");
    el.style.left = "50%";
    el.style.top = "50%";
    el.style.transform = "translate(-50%, -50%)";
    el.querySelector("#ja-event-title").focus({ preventScroll: true });
  }

  function closePopup() {
    if (!popup || popup.hidden) return;
    popup.hidden = true;
    if (lastTrigger && lastTrigger.isConnected) {
      lastTrigger.setAttribute("aria-expanded", "false");
      lastTrigger.focus({ preventScroll: true });
    }
    lastTrigger = null;
  }

  function bindDragging(panel, handleSelector) {
    var handle = panel.querySelector(handleSelector || "[data-ja-event-drag-handle]");
    var drag = null;
    handle.addEventListener("pointerdown", function (event) {
      if (event.target.closest("button")) return;
      var rect = panel.getBoundingClientRect();
      drag = { x: event.clientX, y: event.clientY, left: rect.left, top: rect.top };
      panel.style.left = rect.left + "px";
      panel.style.top = rect.top + "px";
      panel.style.transform = "none";
      handle.setPointerCapture(event.pointerId);
      event.preventDefault();
    });
    handle.addEventListener("pointermove", function (event) {
      if (!drag) return;
      var width = panel.offsetWidth, height = panel.offsetHeight;
      var left = drag.left + event.clientX - drag.x;
      var top = drag.top + event.clientY - drag.y;
      left = Math.max(8, Math.min(left, window.innerWidth - width - 8));
      top = Math.max(8, Math.min(top, window.innerHeight - Math.min(height, window.innerHeight) - 8));
      panel.style.left = left + "px";
      panel.style.top = top + "px";
    });
    function stopDrag() { drag = null; }
    handle.addEventListener("pointerup", stopDrag);
    handle.addEventListener("pointercancel", stopDrag);
  }

  document.addEventListener("click", function (event) {
    var listTrigger = event.target.closest("[data-ja-events-list]");
    if (listTrigger) { event.preventDefault(); if (!isAuthenticated()) { document.getElementById("accountOpenBtn")?.click(); return; } if (isPrashnaContext(listTrigger)) return; openListPopup(listTrigger); return; }
    var trigger = event.target.closest("[data-ja-save-event]");
    if (!trigger) return;
    event.preventDefault();
    if (!isAuthenticated()) {
      document.getElementById("accountOpenBtn")?.click();
      syncButtonVisibility();
      return;
    }
    if (isPrashnaContext(trigger)) {
      syncButtonVisibility();
      return;
    }
    openPopup(trigger);
  });
  // Follow the workspace-wide auth contract used by premium Dasha and Transit:
  // jaAuthReady for initial state, then ja-auth-state-changed for updates.
  if (window.jaAuthReady && typeof window.jaAuthReady.then === "function") {
    window.jaAuthReady.then(function (user) { syncButtonVisibility(user); });
  } else {
    syncButtonVisibility(window.jaAuthUser || null);
  }
  window.addEventListener("ja-auth-state-changed", function (event) {
    var user = event && event.detail && Object.prototype.hasOwnProperty.call(event.detail, "user")
      ? event.detail.user : null;
    if (!user) { closePopup(); closeListPopup(); }
    syncButtonVisibility(user);
  });

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && listPopup && !listPopup.hidden) { event.preventDefault(); closeListPopup(); return; }
    if (event.key === "Escape" && popup && !popup.hidden) {
      event.preventDefault();
      closePopup();
    }
  });
  window.addEventListener("resize", function () {
    if (listPopup && !listPopup.hidden) { var lr = listPopup.getBoundingClientRect(); listPopup.style.left = Math.max(8, Math.min(lr.left, window.innerWidth - lr.width - 8)) + "px"; listPopup.style.top = Math.max(8, Math.min(lr.top, window.innerHeight - lr.height - 8)) + "px"; listPopup.style.transform = "none"; }
    if (!popup || popup.hidden) return;
    var rect = popup.getBoundingClientRect();
    var left = Math.max(8, Math.min(rect.left, window.innerWidth - rect.width - 8));
    var top = Math.max(8, Math.min(rect.top, window.innerHeight - rect.height - 8));
    popup.style.left = left + "px";
    popup.style.top = top + "px";
    popup.style.transform = "none";
  });
})();

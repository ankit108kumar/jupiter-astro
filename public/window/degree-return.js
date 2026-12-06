/* Jupiter Astro · Degree Return popup — corrected sidereal ephemeris integration. */
(function () {
  "use strict";
  if (window.JADegreeReturn) return;

  var WINDOW_ID = "ja-degree-return-window";
  var windowEl = null;
  var maximized = false;
  var previousBounds = null;
  var dragState = null;
  var authPrompt = null;
  var chartConfigs = Object.create(null);
  var activeConfigChartId = null;

  function currentUser() {
    return window.jaAuthUser ||
      (window.firebaseAuth && window.firebaseAuth.currentUser) || null;
  }

  function waitForAuthReady() {
    if (currentUser()) return Promise.resolve(currentUser());
    if (window.jaAuthStateReady === true) return Promise.resolve(null);
    if (window.jaAuthReady && typeof window.jaAuthReady.then === "function") {
      return window.jaAuthReady.then(function (user) {
        return currentUser() || user || null;
      }, function () { return currentUser(); });
    }
    return new Promise(function (resolve) {
      var finished = false;
      var timeout = window.setTimeout(function () { finish(currentUser()); }, 10000);
      function finish(user) {
        if (finished) return;
        finished = true;
        window.clearTimeout(timeout);
        window.removeEventListener("ja-auth-state-changed", onAuthState);
        resolve(currentUser() || user || null);
      }
      function onAuthState(event) {
        finish(event && event.detail ? event.detail.user : currentUser());
      }
      window.addEventListener("ja-auth-state-changed", onAuthState, { once: true });
      if (window.jaAuthReady && typeof window.jaAuthReady.then === "function") {
        window.jaAuthReady.then(function (user) { finish(currentUser() || user); },
          function () { finish(currentUser()); });
      }
    });
  }

  function editable(target) {
    return !!(target && (target.isContentEditable ||
      (target.closest && target.closest(
        '[contenteditable="true"],[role="textbox"],input,textarea,select'
      ))));
  }

  function showAuthPrompt() {
    if (authPrompt) return;
    authPrompt = document.createElement("div");
    authPrompt.className = "jdr-auth-prompt";
    authPrompt.setAttribute("role", "status");
    authPrompt.setAttribute("aria-live", "polite");
    var message = document.createElement("span");
    message.textContent = "Please sign in to open Degree Return.";
    var action = document.createElement("button");
    action.type = "button";
    action.textContent = "Log in";
    action.addEventListener("click", function () {
      dismissAuthPrompt();
      var accountButton = document.getElementById("accountOpenBtn");
      if (accountButton) accountButton.click();
      else window.location.assign("/8a9K79m85R0t2B7x6C7p48n8V16d0J85.html#account");
    });
    authPrompt.append(message, action);
    document.body.appendChild(authPrompt);
  }

  function dismissAuthPrompt() {
    if (authPrompt && authPrompt.parentNode) authPrompt.parentNode.removeChild(authPrompt);
    authPrompt = null;
  }

  function createWindow() {
    if (windowEl) return;
    windowEl = document.createElement("section");
    windowEl.id = WINDOW_ID;
    windowEl.className = "jdr-window";
    windowEl.setAttribute("role", "dialog");
    windowEl.setAttribute("aria-label", "Jupiter Astro Degree Return");
    windowEl.setAttribute("aria-modal", "false");
    windowEl.setAttribute("aria-hidden", "true");
    windowEl.innerHTML =
      '<header class="jdr-titlebar" data-jdr-drag-handle>' +
        '<div class="jdr-window-controls" aria-label="Window controls">' +
          '<button class="jdr-dot close" type="button" data-jdr-action="close" title="Close" aria-label="Close"></button>' +
          '<button class="jdr-dot minimize" type="button" data-jdr-action="minimize" title="Minimize" aria-label="Minimize"></button>' +
          '<button class="jdr-dot maximize" type="button" data-jdr-action="maximize" title="Maximize or restore" aria-label="Maximize"></button>' +
        '</div>' +
        '<div class="jdr-window-title">Jupiter Astro · Degree Return</div>' +
        '<div class="jdr-titlebar-tools"><span class="jdr-shortcut-hint"><kbd>D</kbd> to open</span></div>' +
      '</header>' +
      '<main class="jdr-main">' +
        '<section class="jdr-context-bar" aria-label="Kundali context">' +
          '<label class="jdr-chart-field"><span>ACTIVE KUNDALI</span><select data-jdr-chart aria-label="Select active Kundali"><option value="">No active Research Kundali</option></select></label>' +
          '<div class="jdr-context-note"><span class="jdr-context-dot"></span><span data-jdr-context-status>Connect a Research Kundali to identify natal degrees</span></div>' +
        '</section>' +
        '<section class="jdr-search-card" aria-label="Degree return search parameters">' +
          '<div class="jdr-card-heading"><div><h2>Degree Return</h2><p>Find every exact transit crossing of a natal or custom zodiac degree</p></div><span class="jdr-phase-label">RESEARCH TOOL</span></div>' +
          '<div class="jdr-form-grid">' +
            '' +
            '<label class="jdr-field"><span>BIRTH POINT</span><select data-jdr-birth-point><option value="same-planet">Its own birth degree</option><option value="other-planet">Another planet’s birth degree</option><option value="ascendant">Ascendant degree</option><option value="custom">Custom zodiac degree</option></select></label>' +
            '<label class="jdr-field"><span>RASHI</span><select data-jdr-rashi-mode><option value="same">Same as birth rashi</option><option value="any">Any rashi</option><option value="select">Select rashi</option></select></label>' +
            '<label class="jdr-field jdr-reference-field" data-jdr-reference-wrap hidden><span>REFERENCE PLANET</span><select data-jdr-reference-planet><option>Sun</option><option>Moon</option><option>Mars</option><option>Mercury</option><option>Jupiter</option><option>Venus</option><option>Saturn</option><option>Rahu</option><option>Ketu</option></select></label>' +
            '<label class="jdr-field jdr-sign-field" data-jdr-sign-wrap hidden><span>TARGET RASHI</span><select data-jdr-sign><option value="0">Mesha</option><option value="1">Vrishabha</option><option value="2">Mithuna</option><option value="3">Karka</option><option value="4">Simha</option><option value="5">Kanya</option><option value="6">Tula</option><option value="7">Vrischika</option><option value="8">Dhanu</option><option value="9">Makara</option><option value="10">Kumbha</option><option value="11">Meena</option></select></label>' +
          '</div>' +
          '<section class="jdr-planet-section" aria-label="Transit planet searches">' +
            '<div class="jdr-planet-heading"><div><h3>PLANET SEARCHES</h3><p>Add one or more planets. Each planet has its own degree-orb period and results.</p></div><button type="button" class="jdr-add-planet" data-jdr-action="add-planet">＋ Add planet</button></div>' +
            '<div class="jdr-planet-list" data-jdr-planet-list>' +
              '<div class="jdr-planet-row" data-jdr-planet-row>' +
                '<div class="jdr-planet-row-title"><strong>Planet 1</strong><button type="button" class="jdr-remove-planet" data-jdr-action="remove-planet" disabled aria-label="Remove planet">×</button></div>' +
                '<div class="jdr-planet-row-fields"><label class="jdr-field"><span>TRANSIT PLANET</span><select data-jdr-transit-planet><option>Saturn</option><option>Jupiter</option><option>Mars</option><option>Sun</option><option>Venus</option><option>Mercury</option><option>Moon</option><option>Rahu</option><option>Ketu</option></select></label><label class="jdr-field"><span>DEGREE ORB (±)</span><div class="jdr-orb-input"><input type="number" min="0" max="5" step="0.1" value="1" data-jdr-orb><span>°</span></div></label></div>' +
                '<p class="jdr-planet-help">Period = entry into and exit from the selected orb. Exact return is the instant of exact longitude.</p>' +
              '</div>' +
            '</div>' +
          '</section>' +
          '<div class="jdr-custom-degree" data-jdr-custom-wrap hidden>' +
            '<div class="jdr-custom-degree-title">CUSTOM TARGET LONGITUDE</div>' +
            '<div class="jdr-degree-inputs"><label><span>RASHI</span><select data-jdr-custom-sign><option>Mesha</option><option>Vrishabha</option><option>Mithuna</option><option>Karka</option><option>Simha</option><option>Kanya</option><option>Tula</option><option>Vrischika</option><option>Dhanu</option><option>Makara</option><option>Kumbha</option><option>Meena</option></select></label><label><span>DEGREE</span><input type="number" min="0" max="29" value="7" data-jdr-degree></label><label><span>MINUTE</span><input type="number" min="0" max="59" value="19" data-jdr-minute></label><label><span>SECOND</span><input type="number" min="0" max="59" value="15" data-jdr-second></label></div>' +
          '</div>' +
          '<div class="jdr-date-grid">' +
            '<label class="jdr-field"><span>FROM · TIME OF BIRTH</span><input type="datetime-local" data-jdr-from></label>' +
            '<label class="jdr-field"><span>TO · AGE 90</span><input type="datetime-local" data-jdr-to></label>' +
            '<button class="jdr-find-button" type="button" data-jdr-action="find">Find dates <span aria-hidden="true">→</span></button>' +
          '</div>' +
          '<div class="jdr-notice" data-jdr-notice role="status" aria-live="polite">Ready. Configure the degree reference, planets and date range.</div>' +
        '</section>' +
        '<section class="jdr-results-card" aria-label="Degree return results">' +
          '<div class="jdr-results-heading"><div><h3>Planet-wise results</h3><p data-jdr-results-subtitle>Each selected planet will have a separate result table below.</p></div><span class="jdr-result-count" data-jdr-count>1 planet</span></div>' +
          '<div class="jdr-summary" data-jdr-summary>Configure one or more planets and a search period. Results will be grouped separately for each planet.</div>' +
          '<div class="jdr-result-groups" data-jdr-result-groups></div>' +
          '<p class="jdr-result-footnote">From = entry into the selected degree orb · Exact Return = exact longitude crossing · To = exit from the orb. Direct, retrograde and stationary motion will be classified separately.</p>' +
        '</section>' +
      '</main>' +
      '<footer class="jdr-footer"><span data-jdr-footer-status>Degree Return · Ephemeris connected</span><span>IST results · Press D to toggle · Esc to close</span></footer>';

    document.body.appendChild(windowEl);
    windowEl.addEventListener("click", handleClick);
    windowEl.querySelector("[data-jdr-birth-point]").addEventListener("change", updateConditionalFields);
    windowEl.querySelector("[data-jdr-rashi-mode]").addEventListener("change", updateConditionalFields);
    windowEl.querySelector("[data-jdr-chart]").addEventListener("change", function () {
      var nextId = this.value;
      saveActiveChartConfig();
      var registry = window.JupiterTransitTimelineCharts;
      if (registry && typeof registry.setActive === "function" && nextId) {
        registry.setActive(nextId, true);
      }
      syncChartSelector();
    });
    var dragHandle = windowEl.querySelector("[data-jdr-drag-handle]");
    dragHandle.addEventListener("pointerdown", startDragging);
    installDragging();
    windowEl.querySelector("[data-jdr-reference-planet]").addEventListener("change", updateSummary);
    windowEl.querySelector("[data-jdr-custom-sign]").addEventListener("change", updateSummary);
    windowEl.querySelector("[data-jdr-planet-list]").addEventListener("change", updatePlanetSummary);
    windowEl.addEventListener("click", handlePlanetAction);
    windowEl.querySelectorAll("[data-jdr-degree],[data-jdr-minute],[data-jdr-second]").forEach(function (input) {
      input.addEventListener("change", updateSummary);
    });
    updateConditionalFields();
    syncChartSelector();
  }

  function updateConditionalFields() {
    if (!windowEl) return;
    var point = windowEl.querySelector("[data-jdr-birth-point]").value;
    var mode = windowEl.querySelector("[data-jdr-rashi-mode]").value;
    windowEl.querySelector("[data-jdr-reference-wrap]").hidden = point !== "other-planet";
    windowEl.querySelector("[data-jdr-custom-wrap]").hidden = point !== "custom";
    windowEl.querySelector("[data-jdr-sign-wrap]").hidden = mode !== "select";
    updateSummary();
  }

  function updateSummary() {
    if (!windowEl) return;
    var pointSelect = windowEl.querySelector("[data-jdr-birth-point]");
    var point = pointSelect.options[pointSelect.selectedIndex].text;
    var summary = windowEl.querySelector("[data-jdr-summary]");
    var count = windowEl.querySelectorAll("[data-jdr-planet-row]").length;
    summary.textContent = count + " planet search" + (count === 1 ? "" : "es") + " configured for " + point.toLowerCase() +
      ". Each planet has an independent orb window and result group.";
  }

  function selectedChartSnapshot() {
    var registry=window.JupiterTransitTimelineCharts;
    var charts=registry&&typeof registry.getCharts==="function"?registry.getCharts():[];
    var chart=charts.find(function(x){return x.id===windowEl.querySelector("[data-jdr-chart]").value;});
    return chart&&chart.snapshot?chart.snapshot:null;
  }
  function targetLongitudesForPlanet(snapshot,config,planet){
    var base;
    if(config.birthPoint==="same-planet")base=snapshot.planetLongitudes&&snapshot.planetLongitudes[planet];
    else if(config.birthPoint==="other-planet")base=snapshot.planetLongitudes&&snapshot.planetLongitudes[config.referencePlanet];
    else if(config.birthPoint==="ascendant")base=snapshot.ascendantLongitude;
    else{
      var d=Number(config.degree),m=Number(config.minute),s=Number(config.second);
      if(!(d>=0&&d<30&&m>=0&&m<60&&s>=0&&s<60))throw new Error("Custom degree, minute or second is outside its valid range.");
      base=Number(config.customSign)*30+d+m/60+s/3600;
    }
    base=Number(base);if(!Number.isFinite(base))throw new Error("Selected natal degree is unavailable. Select a valid Research Kundali.");
    var within=((base%30)+30)%30;
    if(config.rashiMode==="any")return Array.from({length:12},(_,i)=>i*30+within);
    if(config.rashiMode==="select")return[Number(config.sign)*30+within];
    return[((base%360)+360)%360];
  }
  function jdrDate(ms){return new Intl.DateTimeFormat("en-IN",{timeZone:"Asia/Kolkata",day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit",second:"2-digit",hour12:true}).format(new Date(ms))+" IST";}
  function jdrDuration(ms){var s=Math.max(0,Math.floor(ms/1000)),d=Math.floor(s/86400),h=Math.floor(s%86400/3600),m=Math.floor(s%3600/60),z=s%60;return(d?d+"d ":"")+h+"h "+m+"m "+z+"s";}
  function jdrDegree(lon){var names=["Aries","Taurus","Gemini","Cancer","Leo","Virgo","Libra","Scorpio","Sagittarius","Capricorn","Aquarius","Pisces"],v=((Number(lon)%360)+360)%360,i=Math.floor(v/30);return names[i]+" "+(v-i*30).toFixed(4)+"°";}
  function jdrCell(row,value,tag){var el=document.createElement(tag||"td");el.textContent=value==null?"—":String(value);row.appendChild(el);return el;}
  function jdrTable(headers){var wrap=document.createElement("div");wrap.className="jdr-table-wrap";var table=document.createElement("table"),thead=document.createElement("thead"),tr=document.createElement("tr"),body=document.createElement("tbody");headers.forEach(h=>jdrCell(tr,h,"th"));thead.appendChild(tr);table.append(thead,body);wrap.appendChild(table);return{wrap,body};}
  function renderSearchResults(result){
    var host=windowEl.querySelector("[data-jdr-result-groups]");host.replaceChildren();
    var common=document.createElement("section");common.className="jdr-planet-result";var heading=document.createElement("div");heading.className="jdr-planet-result-heading";
    jdrCell(heading,result.planetResults.length>1?"Common simultaneous windows":"Matching degree-orb periods","strong");
    var badge=document.createElement("span");badge.className="jdr-result-count";badge.textContent=result.commonIntervals.length+" period(s)";heading.appendChild(badge);common.appendChild(heading);
    var ct=jdrTable(["#","FROM · COMMON ENTRY","TO · COMMON EXIT","DURATION","SIMULTANEOUS CONDITIONS"]);
    if(result.commonIntervals.length)result.commonIntervals.forEach(it=>{var row=document.createElement("tr");jdrCell(row,it.index);jdrCell(row,jdrDate(it.entryMs));jdrCell(row,jdrDate(it.exitMs));jdrCell(row,jdrDuration(it.durationMs));jdrCell(row,it.planets.map(p=>p.planet+" · "+jdrDegree(p.targetLongitude)+" ±"+p.orb+"°").join(" | "));ct.body.appendChild(row);});
    else{var row=document.createElement("tr"),cell=jdrCell(row,"No simultaneous period found in this date range.");cell.colSpan=5;cell.className="jdr-empty-cell";ct.body.appendChild(row);}
    common.appendChild(ct.wrap);host.appendChild(common);
    result.planetResults.forEach(pr=>{
      var group=document.createElement("section");group.className="jdr-planet-result";var h=document.createElement("div");h.className="jdr-planet-result-heading";jdrCell(h,pr.planet,"strong");
      var o=document.createElement("span");o.textContent="Orb ±"+pr.orb+"°";h.appendChild(o);var n=document.createElement("span");n.className="jdr-result-count";n.textContent=pr.orbIntervals.length+" orb period(s)";h.appendChild(n);group.appendChild(h);
      var table=jdrTable(["#","TARGET DEGREE","FROM · ENTRY","EXACT RETURN","TO · EXIT","DURATION","MOTION"]);
      if(pr.orbIntervals.length)pr.orbIntervals.forEach(it=>{
        var events=pr.exactReturns.filter(e=>e.targetLongitude===it.targetLongitude&&e.timestampMs>=it.entryMs&&e.timestampMs<=it.exitMs);
        (events.length?events:[null]).forEach(e=>{var row=document.createElement("tr");jdrCell(row,it.index);jdrCell(row,jdrDegree(it.targetLongitude));jdrCell(row,jdrDate(it.entryMs));jdrCell(row,e?jdrDate(e.timestampMs)+" · "+e.motion:"—");jdrCell(row,jdrDate(it.exitMs));jdrCell(row,jdrDuration(it.durationMs));jdrCell(row,it.entryMotion+" → "+it.exitMotion);table.body.appendChild(row);});
      });else{var row=document.createElement("tr"),cell=jdrCell(row,"No degree-orb period found.");cell.colSpan=7;cell.className="jdr-empty-cell";table.body.appendChild(row);}
      group.append(h,table.wrap);host.appendChild(group);
    });
    windowEl.querySelector("[data-jdr-results-subtitle]").textContent=result.planetResults.length>1?"Individual periods are shown below; the first table lists every interval when all selected planets satisfy their own orb simultaneously.":"Exact crossings and orb-entry/orb-exit periods for the selected planet.";
    windowEl.querySelector("[data-jdr-summary]").textContent=result.diagnostics.planetCount+" planet search(es) · "+result.diagnostics.totalSamples.toLocaleString("en-IN")+" ephemeris samples · "+result.commonIntervals.length+" matching period(s).";
  }
  async function runSearch(){
    if(!windowEl)return;var notice=windowEl.querySelector("[data-jdr-notice]"),button=windowEl.querySelector('[data-jdr-action="find"]');
    try{
      var engine=window.JADegreeReturnEngine;if(!engine||typeof engine.calculate!=="function")throw new Error("Degree Return engine has not loaded. Reload the page and try again.");
      if(typeof window.JADegreeReturnLongitudeAt!=="function")throw new Error("Corrected sidereal ephemeris callback is unavailable.");
      var snapshot=selectedChartSnapshot();if(!snapshot)throw new Error("Generate or select a Research Kundali first.");
      var config=readChartConfig(),fromMs=new Date(config.from).getTime(),toMs=new Date(config.to).getTime();
      if(!Number.isFinite(fromMs)||!Number.isFinite(toMs)||toMs<=fromMs)throw new Error("Enter a valid From and To date range.");
      var planets=config.planets.map(item=>{var orb=Number(item.orb);if(!(orb>0&&orb<=5))throw new Error("Each orb must be greater than 0° and no more than 5°.");
        return{planet:item.planet,targetLongitudes:targetLongitudesForPlanet(snapshot,config,item.planet),orb,
          maxStepDays:item.planet==="Moon"?0.1:(["Sun","Mercury","Venus","Mars"].includes(item.planet)?0.25:0.5)};});
      if(!planets.length)throw new Error("Add at least one transit planet.");
      button.disabled=true;button.textContent="Calculating…";notice.textContent="Calculating crossings using the corrected sidereal ephemeris…";notice.classList.add("is-info");
      await new Promise(resolve=>window.requestAnimationFrame(resolve));
      var result=engine.calculate({planets,fromMs,toMs,longitudeAt:window.JADegreeReturnLongitudeAt,options:{maxStepDays:0.5,timeToleranceMs:500,maxSamplesPerPlanet:500000,longitudeSource:"Jupiter Astro corrected sidereal ephemeris (PCHIP correction where available; native sidereal fallback otherwise)"}});
      renderSearchResults(result);notice.textContent="Calculation completed. All timestamps are shown in India Standard Time (IST).";notice.classList.remove("is-info");
      windowEl.querySelector("[data-jdr-footer-status]").textContent="Degree Return · "+result.diagnostics.totalSamples.toLocaleString("en-IN")+" samples";saveActiveChartConfig();
    }catch(error){notice.textContent=error&&error.message?error.message:"Degree Return calculation failed.";notice.classList.add("is-info");}
    finally{if(button){button.disabled=false;button.innerHTML='Find dates <span aria-hidden="true">→</span>';}}
  }

  function handlePlanetAction(event) {
    var button = event.target.closest("[data-jdr-action]");
    if (!button) return;
    if (button.dataset.jdrAction === "add-planet") {
      var list = windowEl.querySelector("[data-jdr-planet-list]");
      var rows = Array.from(list.querySelectorAll("[data-jdr-planet-row]"));
      if (rows.length >= 9) {
        windowEl.querySelector("[data-jdr-notice]").textContent = "All nine planetary search slots are already in use.";
        return;
      }
      var selectedPlanets = rows.map(function (existingRow) {
        return existingRow.querySelector("[data-jdr-transit-planet]").value;
      });
      var availablePlanet = ["Saturn", "Jupiter", "Mars", "Sun", "Venus", "Mercury", "Moon", "Rahu", "Ketu"]
        .find(function (planet) { return selectedPlanets.indexOf(planet) === -1; });
      if (!availablePlanet) {
        windowEl.querySelector("[data-jdr-notice]").textContent = "Each transit planet can be added only once. Remove a planet to add it again.";
        return;
      }
      var row = document.createElement("div");
      row.className = "jdr-planet-row";
      row.setAttribute("data-jdr-planet-row", "");
      row.innerHTML =
        '<div class="jdr-planet-row-title"><strong>Planet ' + (rows.length + 1) + '</strong><button type="button" class="jdr-remove-planet" data-jdr-action="remove-planet" aria-label="Remove planet">×</button></div>' +
        '<div class="jdr-planet-row-fields"><label class="jdr-field"><span>TRANSIT PLANET</span><select data-jdr-transit-planet><option>Saturn</option><option>Jupiter</option><option>Mars</option><option>Sun</option><option>Venus</option><option>Mercury</option><option>Moon</option><option>Rahu</option><option>Ketu</option></select></label><label class="jdr-field"><span>DEGREE ORB (±)</span><div class="jdr-orb-input"><input type="number" min="0" max="5" step="0.1" value="1" data-jdr-orb><span>°</span></div></label></div>' +
        '<p class="jdr-planet-help">Period = entry into and exit from the selected orb. Exact return is the instant of exact longitude.</p>';
      row.querySelector("[data-jdr-transit-planet]").value = availablePlanet;
      list.appendChild(row);
      refreshPlanetRows();
      updateSummary();
    } else if (button.dataset.jdrAction === "remove-planet") {
      var target = button.closest("[data-jdr-planet-row]");
      if (target && windowEl.querySelectorAll("[data-jdr-planet-row]").length > 1) {
        target.remove();
        refreshPlanetRows();
        updateSummary();
      }
    }
  }

  function refreshPlanetRows() {
    if (!windowEl) return;
    var rows = Array.from(windowEl.querySelectorAll("[data-jdr-planet-row]"));
    var selects = rows.map(function (row) {
      return row.querySelector("[data-jdr-transit-planet]");
    });
    var selectedValues = selects.map(function (select) { return select.value; });
    rows.forEach(function (row, index) {
      row.querySelector(".jdr-planet-row-title strong").textContent = "Planet " + (index + 1);
      row.querySelector("[data-jdr-action=remove-planet]").disabled = rows.length === 1;
      var select = selects[index];
      Array.from(select.options).forEach(function (option) {
        var usedByAnotherRow = selectedValues.some(function (value, otherIndex) {
          return otherIndex !== index && value === option.value;
        });
        option.disabled = usedByAnotherRow;
      });
    });
    var addButton = windowEl.querySelector("[data-jdr-action=add-planet]");
    if (addButton) {
      addButton.disabled = rows.length >= 9;
      addButton.title = rows.length >= 9 ? "All nine planets are already selected" : "Add another unique planet";
    }
    var count = windowEl.querySelector("[data-jdr-count]");
    if (count) count.textContent = rows.length + " planet" + (rows.length === 1 ? "" : "s");
  }

  function updatePlanetSummary() {
    updateSummary();
    refreshPlanetRows();
  }

  function renderUiOnlyResultGroups() {
    var host = windowEl.querySelector("[data-jdr-result-groups]");
    host.replaceChildren();
    var rows = Array.from(windowEl.querySelectorAll("[data-jdr-planet-row]"));
    rows.forEach(function (row) {
      var planet = row.querySelector("[data-jdr-transit-planet]").value;
      var orb = row.querySelector("[data-jdr-orb]").value;
      var group = document.createElement("section");
      group.className = "jdr-planet-result";
      group.innerHTML =
        '<div class="jdr-planet-result-heading"><strong>' + planet + '</strong><span>Orb ±' + orb + '°</span><span class="jdr-result-count">— crossings</span></div>' +
        '<div class="jdr-table-wrap"><table><thead><tr><th>#</th><th>FROM · ENTRY</th><th>EXACT RETURN</th><th>TO · EXIT</th><th>DURATION</th><th>MOTION</th></tr></thead><tbody><tr><td colspan="6" class="jdr-empty-cell"><span class="jdr-empty-icon">◎</span><strong>No results yet</strong><span>Calculated entry, exact-return and exit timestamps will appear here. Search execution is not connected in this UI phase.</span></td></tr></tbody></table></div>';
      host.appendChild(group);
    });
    refreshPlanetRows();
  }

  function pad2(value) { return String(value).padStart(2, "0"); }

  function formatLocalDateTime(parts) {
    return parts.year + "-" + pad2(parts.month) + "-" + pad2(parts.day) + "T" +
      pad2(parts.hour || 0) + ":" + pad2(parts.minute || 0);
  }

  function addNinetyYears(parts) {
    var date = new Date(parts.year, parts.month - 1, parts.day, parts.hour || 0, parts.minute || 0, parts.second || 0);
    var targetDay = date.getDate();
    date.setFullYear(date.getFullYear() + 90);
    // Preserve month-end birthdays when the target year is not a leap year.
    if (date.getDate() !== targetDay) date.setDate(0);
    return { year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate(), hour: date.getHours(), minute: date.getMinutes() };
  }

  function readChartConfig() {
    if (!windowEl) return null;
    return {
      birthPoint: windowEl.querySelector("[data-jdr-birth-point]").value,
      rashiMode: windowEl.querySelector("[data-jdr-rashi-mode]").value,
      referencePlanet: windowEl.querySelector("[data-jdr-reference-planet]").value,
      sign: windowEl.querySelector("[data-jdr-sign]").value,
      customSign: windowEl.querySelector("[data-jdr-custom-sign]").selectedIndex,
      degree: windowEl.querySelector("[data-jdr-degree]").value,
      minute: windowEl.querySelector("[data-jdr-minute]").value,
      second: windowEl.querySelector("[data-jdr-second]").value,
      from: windowEl.querySelector("[data-jdr-from]").value,
      to: windowEl.querySelector("[data-jdr-to]").value,
      planets: Array.from(windowEl.querySelectorAll("[data-jdr-planet-row]")).map(function (row) {
        return { planet: row.querySelector("[data-jdr-transit-planet]").value, orb: row.querySelector("[data-jdr-orb]").value };
      })
    };
  }

  function saveActiveChartConfig() {
    if (!windowEl || !activeConfigChartId) return;
    chartConfigs[activeConfigChartId] = readChartConfig();
  }

  function restoreChartConfig(chart) {
    if (!windowEl || !chart) return;
    var config = chartConfigs[chart.id] || {};
    var birth = chart.snapshot && chart.snapshot.birthDateTime;
    windowEl.querySelector("[data-jdr-birth-point]").value = config.birthPoint || "same-planet";
    windowEl.querySelector("[data-jdr-rashi-mode]").value = config.rashiMode || "same";
    windowEl.querySelector("[data-jdr-reference-planet]").value = config.referencePlanet || "Sun";
    windowEl.querySelector("[data-jdr-sign]").value = config.sign || "0";
    windowEl.querySelector("[data-jdr-custom-sign]").selectedIndex = config.customSign || 0;
    windowEl.querySelector("[data-jdr-degree]").value = config.degree == null ? "7" : config.degree;
    windowEl.querySelector("[data-jdr-minute]").value = config.minute == null ? "19" : config.minute;
    windowEl.querySelector("[data-jdr-second]").value = config.second == null ? "15" : config.second;

    var from = windowEl.querySelector("[data-jdr-from]");
    var to = windowEl.querySelector("[data-jdr-to]");
    if (Object.prototype.hasOwnProperty.call(config, "from")) {
      from.value = config.from || "";
      to.value = config.to || "";
    } else if (birth && birth.year && birth.month && birth.day) {
      from.value = formatLocalDateTime(birth);
      to.value = formatLocalDateTime(addNinetyYears(birth));
    } else {
      from.value = "";
      to.value = "";
    }

    var list = windowEl.querySelector("[data-jdr-planet-list]");
    list.replaceChildren();
    (config.planets && config.planets.length ? config.planets : [{ planet: "Saturn", orb: "1" }]).slice(0, 9).forEach(function (item, index) {
      var row = document.createElement("div");
      row.className = "jdr-planet-row";
      row.setAttribute("data-jdr-planet-row", "");
      row.innerHTML =
        '<div class="jdr-planet-row-title"><strong>Planet ' + (index + 1) + '</strong><button type="button" class="jdr-remove-planet" data-jdr-action="remove-planet" aria-label="Remove planet">×</button></div>' +
        '<div class="jdr-planet-row-fields"><label class="jdr-field"><span>TRANSIT PLANET</span><select data-jdr-transit-planet><option>Saturn</option><option>Jupiter</option><option>Mars</option><option>Sun</option><option>Venus</option><option>Mercury</option><option>Moon</option><option>Rahu</option><option>Ketu</option></select></label><label class="jdr-field"><span>DEGREE ORB (±)</span><div class="jdr-orb-input"><input type="number" min="0" max="5" step="0.1" value="1" data-jdr-orb><span>°</span></div></label></div>' +
        '<p class="jdr-planet-help">Period = entry into and exit from the selected orb. Exact return is the instant of exact longitude.</p>';
      row.querySelector("[data-jdr-transit-planet]").value = item.planet || "Saturn";
      row.querySelector("[data-jdr-orb]").value = item.orb == null ? "1" : item.orb;
      list.appendChild(row);
    });
    activeConfigChartId = chart.id;
    updateConditionalFields();
    refreshPlanetRows();
    updateSummary();
  }

  function syncChartSelector() {
    if (!windowEl) return;
    var select = windowEl.querySelector("[data-jdr-chart]");
    var registry = window.JupiterTransitTimelineCharts;
    var charts = registry && typeof registry.getCharts === "function" ? registry.getCharts() : [];
    var activeId = registry && typeof registry.getActiveId === "function" ? registry.getActiveId() : "";
    select.replaceChildren();
    if (!charts.length) {
      var empty = document.createElement("option");
      empty.value = "";
      empty.textContent = "No active Research Kundali";
      select.appendChild(empty);
      select.disabled = true;
      windowEl.querySelector("[data-jdr-context-status]").textContent = "Generate or select a Kundali in the workspace";
      return;
    }
    charts.forEach(function (chart) {
      var option = document.createElement("option");
      option.value = chart.id;
      option.textContent = chart.title || "Research Kundali";
      select.appendChild(option);
    });
    select.disabled = false;
    select.value = activeId || charts[0].id;
    var selectedChart = charts.find(function (chart) { return chart.id === select.value; });
    if (selectedChart && selectedChart.id !== activeConfigChartId) {
      saveActiveChartConfig();
      restoreChartConfig(selectedChart);
    }
    windowEl.querySelector("[data-jdr-context-status]").textContent = charts.length + " Research Kundali" + (charts.length === 1 ? "" : "s") + " available";
  }

  function handleClick(event) {
    var actionButton = event.target.closest("[data-jdr-action]");
    if (!actionButton) return;
    var action = actionButton.getAttribute("data-jdr-action");
    if (action === "close") close();
    if (action === "minimize") minimize();
    if (action === "maximize") toggleMaximize();
    if (action === "find") runSearch();
  }

  function close() {
    if (!windowEl) return;
    windowEl.classList.remove("jdr-open", "jdr-maximized");
    windowEl.setAttribute("aria-hidden", "true");
    document.body.classList.remove("jdr-window-open");
    maximized = false;
  }

  function minimize() {
    if (!windowEl || !isOpen()) return;
    windowEl.classList.remove("jdr-open");
    document.body.classList.remove("jdr-window-open");
  }

  function isOpen() {
    return !!windowEl && windowEl.classList.contains("jdr-open");
  }

  function toggleMaximize() {
    if (!windowEl) return;
    if (!maximized) {
      var rect = windowEl.getBoundingClientRect();
      previousBounds = { left: rect.left, top: rect.top, width: rect.width, height: rect.height };
      windowEl.style.left = "";
      windowEl.style.top = "";
      windowEl.style.width = "";
      windowEl.style.height = "";
      windowEl.style.transform = "";
      windowEl.classList.add("jdr-maximized");
      maximized = true;
    } else {
      windowEl.classList.remove("jdr-maximized");
      maximized = false;
      if (previousBounds) {
        windowEl.style.left = previousBounds.left + "px";
        windowEl.style.top = previousBounds.top + "px";
        windowEl.style.width = previousBounds.width + "px";
        windowEl.style.height = previousBounds.height + "px";
        windowEl.style.transform = "none";
      }
    }
  }

  function startDragging(event) {
    if (event.button !== 0 || event.target.closest("button,select,input,label")) return;
    if (maximized) toggleMaximize();
    var rect = windowEl.getBoundingClientRect();
    windowEl.style.transform = "none";
    windowEl.style.left = rect.left + "px";
    windowEl.style.top = rect.top + "px";
    dragState = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, left: rect.left, top: rect.top };
    windowEl.querySelector("[data-jdr-drag-handle]").setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  function installDragging() {
    if (!windowEl) return;
    var handle = windowEl.querySelector("[data-jdr-drag-handle]");
    handle.addEventListener("pointermove", function (event) {
      if (!dragState || event.pointerId !== dragState.pointerId) return;
      var maxLeft = Math.max(0, window.innerWidth - 100);
      var maxTop = Math.max(0, window.innerHeight - 48);
      windowEl.style.left = Math.max(-windowEl.offsetWidth + 100, Math.min(maxLeft, dragState.left + event.clientX - dragState.x)) + "px";
      windowEl.style.top = Math.max(0, Math.min(maxTop, dragState.top + event.clientY - dragState.y)) + "px";
    });
    function stop(event) {
      if (dragState && event.pointerId === dragState.pointerId) dragState = null;
    }
    handle.addEventListener("pointerup", stop);
    handle.addEventListener("pointercancel", stop);
  }

  async function open() {
    var user = await waitForAuthReady();
    if (!currentUser() && !user) { showAuthPrompt(); return false; }
    dismissAuthPrompt();
    createWindow();
    windowEl.classList.add("jdr-open");
    document.body.classList.add("jdr-window-open");
    windowEl.setAttribute("aria-hidden", "false");
    syncChartSelector();
    return true;
  }

  function toggle() {
    if (isOpen()) { close(); return; }
    open();
  }

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && isOpen()) {
      event.preventDefault();
      event.stopImmediatePropagation();
      close();
      return;
    }
    if (event.code !== "KeyD" || event.ctrlKey || event.metaKey || event.altKey ||
        event.shiftKey || event.repeat || event.isComposing || editable(event.target)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    toggle();
  }, true);

  window.addEventListener("ja-transit-charts-changed", function () {
    if (windowEl) syncChartSelector();
  });
  window.addEventListener("ja-auth-state-changed", function (event) {
    var user = event && event.detail && Object.prototype.hasOwnProperty.call(event.detail, "user")
      ? event.detail.user : currentUser();
    if (!user && !currentUser()) close();
    if (user) dismissAuthPrompt();
  });

  window.JADegreeReturn = {
    open: open, close: close, minimize: minimize, toggle: toggle,
    isOpen: isOpen, syncChartSelector: syncChartSelector,
    phase: "ui-only"
  };
})();

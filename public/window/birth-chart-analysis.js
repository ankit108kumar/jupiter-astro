/* Jupiter Astro · Birth Chart Analysis — Transit Timeline window language */
(function () {
  "use strict";
  if (window.JABirthChartAnalysis) return;
  var win=null, maximized=false, restoreBounds=null, drag=null, activeSection="bcp", activeVarga="D9", refreshTimer=0;
  var sections=[
    ["bcp","BCP","Birth chart parameters and core planetary context"],
    ["houses","Planet in Houses","House-wise planetary placement"],
    ["rashi","Planet in Rashi","Sign-wise planetary placement"],
    ["lordship","Lordship Connection","House ownership and dispositor relationships"],
    ["combination","Planetary Combination","Conjunctions, aspects and planetary associations"],
    ["yoga","Yoga","Yoga formations and qualifying conditions"]
  ];
  var vargas=[["D1","Rashi"],["D2","Hora"],["D3","Drekkana"],["D4","Chaturthamsha"],["D7","Saptamsha"],["D9","Navamsa"],["D10","Dashamsha"],["D12","Dwadashamsha"],["D16","Shodashamsha"],["D20","Vimshamsha"],["D24","Chaturvimshamsha"],["D27","Saptavimshamsha"],["D30","Trimshamsha"],["D40","Khavedamsha"],["D45","Akshavedamsha"],["D60","Shashtiamsha"]];
  var $=function(s,r){return (r||document).querySelector(s);};
  function authUser(){return window.jaAuthUser||(window.firebaseAuth&&window.firebaseAuth.currentUser)||null;}
  function editable(t){return !!(t&&(t.isContentEditable||(t.closest&&t.closest("input,textarea,select,[contenteditable=true],[role=textbox]"))));}
  function registry(){return window.JupiterTransitTimelineCharts;}
  function chartList(){var r=registry();return r&&r.getCharts?r.getCharts():[];}
  function activeId(){var r=registry();return r&&r.getActiveId?r.getActiveId():"";}
  function activeTarget(){var id=activeId();return id?document.querySelector('[data-ja-transit-chart-prefix="'+CSS.escape(id)+'"]'):null;}
  function notify(msg){var n=$("[data-bca-status]",win);if(n)n.textContent=msg;}
  function ensure(){
    if(win)return;
    win=document.createElement("section");win.id="jaBirthChartAnalysisWindow";win.className="jtt-bca-window";win.hidden=true;
    win.setAttribute("role","dialog");win.setAttribute("aria-modal","false");win.setAttribute("aria-label","Birth Chart Analysis");
    win.innerHTML=
      '<header class="jtt-titlebar" data-bca-drag>'+
        '<div class="jtt-window-controls"><button class="jtt-dot close" data-bca-action="close" aria-label="Close" title="Close"></button><button class="jtt-dot minimize" data-bca-action="minimize" aria-label="Minimize" title="Minimize"></button><button class="jtt-dot maximize" data-bca-action="maximize" aria-label="Maximize" title="Maximize"></button></div>'+
        '<div class="jtt-window-title">Jupiter Astro · Birth Chart Analysis</div>'+
        '<div class="jtt-titlebar-tools jtt-bca-pickers">'+
          '<label class="jtt-bca-picker">Kundali <select data-bca-chart aria-label="Select Kundali"></select></label>'+
          '<label class="jtt-bca-picker">Divisional chart <select data-bca-varga aria-label="Select divisional chart">'+vargas.map(function(v){return '<option value="'+v[0]+'">'+v[0]+' · '+v[1]+'</option>';}).join("")+'</select></label>'+
          '<button class="jtt-tool-button" data-bca-action="refresh" title="Refresh chart context" aria-label="Refresh">↻</button>'+
        '</div>'+
      '</header>'+
      '<div class="jtt-bca-body">'+
        '<aside class="jtt-bca-chart"><div class="jtt-bca-chart-head"><strong data-bca-chart-title>Selected Kundali</strong><span data-bca-chart-subtitle>Active workspace chart</span></div><div class="jtt-bca-chart-stage" data-bca-chart-stage><div class="jtt-table-empty">Select or generate a Kundali in the workspace.</div></div></aside>'+
        '<main class="jtt-bca-analysis"><nav class="jtt-bca-tabs" aria-label="Analysis sections">'+sections.map(function(s,i){return '<button type="button" data-bca-section="'+s[0]+'" class="'+(i===0?"active":"")+'"><span>'+String(i+1).padStart(2,"0")+'</span>'+s[1]+'</button>';}).join("")+'</nav><section class="jtt-bca-content" data-bca-content></section></main>'+
      '</div>'+
      '<footer class="jtt-bca-footer"><span data-bca-status>Chart context</span><span>Press B to toggle · Esc to close</span></footer>';
    document.body.appendChild(win);
    win.addEventListener("click",function(e){
      var a=e.target.closest("[data-bca-action]");if(a){var action=a.dataset.bcaAction;if(action==="close"||action==="minimize")close();else if(action==="maximize")maximize();else if(action==="refresh")sync();return;}
      var s=e.target.closest("[data-bca-section]");if(s)selectSection(s.dataset.bcaSection);
    });
    $("[data-bca-chart]",win).addEventListener("change",function(){var r=registry();if(r&&r.setActive)r.setActive(this.value,true);sync();});
    $("[data-bca-varga]",win).addEventListener("change",function(){activeVarga=this.value;applyVargaToWorkspace();});
    $("[data-bca-drag]",win).addEventListener("pointerdown",startDrag);
    selectSection(activeSection);
  }
  function startDrag(e){if(e.target.closest("button,select,label"))return;drag={x:e.clientX-win.offsetLeft,y:e.clientY-win.offsetTop};window.addEventListener("pointermove",moveDrag);window.addEventListener("pointerup",stopDrag,{once:true});}
  function moveDrag(e){if(!drag||maximized)return;win.style.left=Math.max(0,Math.min(innerWidth-win.offsetWidth,e.clientX-drag.x))+"px";win.style.top=Math.max(0,Math.min(innerHeight-55,e.clientY-drag.y))+"px";win.style.transform="none";}
  function stopDrag(){drag=null;window.removeEventListener("pointermove",moveDrag);}
  function maximize(){if(!win)return;if(!maximized){restoreBounds={left:win.style.left,top:win.style.top,width:win.style.width,height:win.style.height,transform:win.style.transform};maximized=true;win.classList.add("jtt-bca-maximized");}else{maximized=false;win.classList.remove("jtt-bca-maximized");if(restoreBounds){Object.assign(win.style,restoreBounds);}}}
  function sync(){
    if(!win)return;
    var list=chartList(),id=activeId(),select=$("[data-bca-chart]",win),current=list.find(function(c){return c.id===id;})||list[0];
    select.replaceChildren();
    list.forEach(function(c){var o=document.createElement("option");o.value=c.id;o.textContent=c.title||"Research Kundali";select.appendChild(o);});
    select.disabled=list.length===0;select.hidden=list.length<2;
    if(current)select.value=current.id;
    $("[data-bca-chart-title]",win).textContent=current?(current.title||"Selected Kundali"):"No active Kundali";
    $("[data-bca-chart-subtitle]",win).textContent=current?"Chart shown from the active workspace":"Generate a Kundali to begin";
    var v=$("[data-bca-varga]",win);v.value=activeVarga;
    renderWorkspaceChart();
    notify(current?"Connected to "+(current.title||"Kundali"):"No chart registered in the workspace");
  }
  function applyVargaToWorkspace(){
    var target=activeTarget();
    if(!target){notify("Select a Kundali first");return;}
    var option=target.querySelector('.chart-dd-option[data-value="'+CSS.escape(activeVarga)+'"]');
    if(option){option.click();notify("Switched workspace chart to "+activeVarga);window.setTimeout(renderWorkspaceChart,80);}
    else{
      /* Overview is the view that owns the divisional chart selector. Switch to it
         using the workspace's existing tab button, then invoke its own option. */
      var tab=target.querySelector('.tab-btn[data-tab="overview"],.tab-btn[ data-tab="overview" ]');
      if(tab)tab.click();
      window.setTimeout(function(){
        var fresh=activeTarget(),item=fresh&&fresh.querySelector('.chart-dd-option[data-value="'+CSS.escape(activeVarga)+'"]');
        if(item){item.click();notify("Switched workspace chart to "+activeVarga);}
        else notify("Open the chart Overview tab to change its divisional chart");
        renderWorkspaceChart();
      },100);
    }
  }
  function renderWorkspaceChart(){
    if(!win)return;var stage=$("[data-bca-chart-stage]",win),target=activeTarget();
    if(!stage)return;stage.replaceChildren();
    if(!target){stage.innerHTML='<div class="jtt-table-empty">Select or generate a Kundali in the workspace.</div>';return;}
    var source=target.querySelector("#"+CSS.escape(target.getAttribute("data-ja-transit-chart-prefix")+"-ov-sec"))||
      target.querySelector("#"+CSS.escape(target.getAttribute("data-ja-transit-chart-prefix")+"-ov-d1"))||
      target.querySelector(".tab-body");
    if(!source){stage.innerHTML='<div class="jtt-table-empty">The selected Kundali is registered. Open its Overview tab to display the chart.</div>';return;}
    var clone=source.cloneNode(true);clone.removeAttribute("id");clone.querySelectorAll("[id]").forEach(function(n){n.removeAttribute("id");});
    clone.querySelectorAll("button,input,select,.chart-dd-menu").forEach(function(n){n.remove();});
    clone.style.display="block";clone.style.width="100%";clone.style.maxWidth="100%";stage.appendChild(clone);
    clone.querySelectorAll("svg,canvas,img").forEach(function(n){n.style.maxWidth="100%";n.style.height="auto";});
  }
  function selectSection(id){
    activeSection=id;if(!win)return;
    win.querySelectorAll("[data-bca-section]").forEach(function(b){b.classList.toggle("active",b.dataset.bcaSection===id);});
    var s=sections.find(function(x){return x[0]===id;})||sections[0];
    $("[data-bca-content]",win).innerHTML='<div class="jtt-bca-section-heading"><span>ANALYSIS MODULE</span><h2>'+s[1]+'</h2><p>'+s[2]+'</p></div><div class="jtt-bca-module-space"><span>✦</span><strong>'+s[1]+'</strong><p>Chart-specific analysis will be displayed here using the selected Kundali and divisional chart.</p></div>';
  }
  function open(){if(!authUser()){var t=document.createElement("div");t.className="jtt-bca-auth-toast";t.textContent="Please sign in to open Birth Chart Analysis.";document.body.appendChild(t);setTimeout(function(){t.remove();},3000);return;}ensure();win.hidden=false;sync();document.body.classList.add("jtt-bca-open");}
  function close(){if(!win)return;win.hidden=true;document.body.classList.remove("jtt-bca-open");}
  function toggle(){if(win&&!win.hidden)close();else open();}
  document.addEventListener("keydown",function(e){
    if(e.key==="Escape"&&win&&!win.hidden){e.preventDefault();e.stopImmediatePropagation();close();return;}
    if(e.key.toLowerCase()!=="b"||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||e.repeat||e.isComposing||editable(e.target))return;
    e.preventDefault();e.stopPropagation();toggle();
  },true);
  window.addEventListener("ja-transit-charts-changed",function(){if(win&&!win.hidden)sync();});
  window.addEventListener("ja-auth-state-changed",function(e){if(!(e&&e.detail&&e.detail.user))close();});
  window.JABirthChartAnalysis={open:open,close:close,toggle:toggle,isOpen:function(){return !!win&&!win.hidden;},sync:sync};
})();
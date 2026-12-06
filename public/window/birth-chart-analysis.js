/* Jupiter Astro · Birth Chart Analysis (B shortcut) */
(function () {
  "use strict";
  if (window.JABirthChartAnalysis) return;
  var overlay=null, win=null, maximized=false, previousBounds=null, drag=null;
  var activeSection="bcp", activeVarga="D1";
  var sections=[
    {id:"bcp",title:"BCP",subtitle:"Birth chart parameters and core planetary context"},
    {id:"houses",title:"Planet in Houses",subtitle:"House-wise placement of the planets"},
    {id:"rashi",title:"Planet in Rashi",subtitle:"Sign-wise placement and dignity"},
    {id:"lordship",title:"Lordship Connection",subtitle:"House ownership and dispositor relationships"},
    {id:"combination",title:"Planetary Combination",subtitle:"Conjunctions, aspects and planetary associations"},
    {id:"yoga",title:"Yoga",subtitle:"Yoga formations and their qualifying conditions"}
  ];
  var vargas=[["D1","Rashi"],["D2","Hora"],["D3","Drekkana"],["D4","Chaturthamsha"],["D7","Saptamsha"],["D9","Navamsa"],["D10","Dashamsha"],["D12","Dwadashamsha"],["D16","Shodashamsha"],["D20","Vimshamsha"],["D24","Chaturvimshamsha"],["D27","Saptavimshamsha"],["D30","Trimshamsha"],["D40","Khavedamsha"],["D45","Akshavedamsha"],["D60","Shashtiamsha"]];
  var $=function(sel,root){return (root||document).querySelector(sel);};
  function esc(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
  function editingTarget(t){return !!(t&&(t.isContentEditable||(t.closest&&t.closest("input,textarea,select,[contenteditable='true'],[role='textbox']"))));}
  function user(){return window.jaAuthUser||(window.firebaseAuth&&window.firebaseAuth.currentUser)||null;}
  function showLogin(){var p=document.createElement("div");p.className="ja-bca-auth-toast";p.textContent="Please sign in to open Birth Chart Analysis.";document.body.appendChild(p);setTimeout(function(){p.remove();},3500);}
  function registry(){return window.JupiterTransitTimelineCharts;}
  function charts(){var r=registry();return r&&r.getCharts?r.getCharts():[];}
  function activeId(){var r=registry();return r&&r.getActiveId?r.getActiveId():"";}
  function selectedChart(){var list=charts();return list.find(function(c){return c.id===activeId();})||list[0]||null;}
  function build(){
    overlay=document.createElement("div");overlay.id="jaBirthChartAnalysisOverlay";overlay.className="ja-bca-overlay";overlay.hidden=true;
    overlay.innerHTML='<section class="ja-bca-window" role="dialog" aria-modal="true" aria-label="Birth Chart Analysis"><header class="ja-bca-titlebar" data-drag><div class="ja-bca-dots"><button data-action="close" aria-label="Close" title="Close">×</button><button data-action="minimize" aria-label="Minimize" title="Minimize">−</button><button data-action="maximize" aria-label="Maximize" title="Maximize">□</button></div><strong>✦ Jupiter Astro · Birth Chart Analysis</strong><div class="ja-bca-pickers"><label>Chart <select id="jaBcaChart"></select></label><label>Divisional chart <select id="jaBcaVarga">'+vargas.map(function(v){return '<option value="'+v[0]+'">'+v[0]+' · '+v[1]+'</option>';}).join("")+'</select></label></div></header><div class="ja-bca-layout"><aside class="ja-bca-chart-panel"><div class="ja-bca-panel-title">Selected Kundali</div><div class="ja-bca-chart-meta" id="jaBcaChartMeta">Select a chart in the workspace</div><div class="ja-bca-chart-stage" id="jaBcaChartStage"><div class="ja-bca-chart-placeholder"><span>✧</span><b>Chart preview</b><small>The selected chart will appear here</small></div></div><div class="ja-bca-varga-note" id="jaBcaVargaNote">D1 · Rashi chart</div></aside><main class="ja-bca-analysis"><nav class="ja-bca-section-nav" aria-label="Analysis sections">'+sections.map(function(s,i){return '<button type="button" data-section="'+s.id+'" class="'+(i===0?'active':'')+'"><span>'+String(i+1).padStart(2,"0")+'</span>'+s.title+'</button>';}).join("")+'</nav><section class="ja-bca-section-content" id="jaBcaSectionContent"></section></main></div><footer class="ja-bca-footer"><span id="jaBcaStatus">Analysis workspace</span><span>Press B to toggle · Esc to close</span></footer></section>';
    document.body.appendChild(overlay);win=$(".ja-bca-window",overlay);
    overlay.addEventListener("click",function(e){var b=e.target.closest("[data-action]");if(b){var a=b.dataset.action;if(a==="close"||a==="minimize")close();if(a==="maximize")maximize();return;}var s=e.target.closest("[data-section]");if(s)selectSection(s.dataset.section);if(e.target===overlay)close();});
    $("#jaBcaChart",overlay).addEventListener("change",function(){var r=registry();if(r)r.setActive(this.value,true);sync();});
    $("#jaBcaVarga",overlay).addEventListener("change",function(){activeVarga=this.value;renderVarga();});
    var handle=$("[data-drag]",overlay);handle.addEventListener("pointerdown",startDrag);window.addEventListener("pointermove",moveDrag);window.addEventListener("pointerup",stopDrag);
    overlay.addEventListener("keydown",function(e){if(e.key==="Escape"){e.preventDefault();close();}});
    selectSection(activeSection);
  }
  function startDrag(e){if(e.target.closest("button,select,label"))return;drag={x:e.clientX-win.offsetLeft,y:e.clientY-win.offsetTop};}
  function moveDrag(e){if(!drag||maximized)return;win.style.left=Math.max(0,Math.min(innerWidth-win.offsetWidth,e.clientX-drag.x))+"px";win.style.top=Math.max(0,Math.min(innerHeight-70,e.clientY-drag.y))+"px";win.style.transform="none";}
  function stopDrag(){drag=null;}
  function maximize(){if(!win)return;maximized=!maximized;win.classList.toggle("is-maximized",maximized);if(!maximized&&previousBounds){win.style.width=previousBounds.width;win.style.height=previousBounds.height;win.style.left=previousBounds.left;win.style.top=previousBounds.top;win.style.transform="none";}}
  function sync(){
    if(!overlay)return;var list=charts(),id=activeId(),sel=$("#jaBcaChart",overlay),meta=$("#jaBcaChartMeta",overlay);
    sel.replaceChildren();list.forEach(function(c){var o=document.createElement("option");o.value=c.id;o.textContent=c.title||"Research Kundali";sel.appendChild(o);});
    var current=list.find(function(c){return c.id===id;})||list[0];sel.hidden=list.length<2;sel.value=current?current.id:"";
    meta.textContent=current?(current.title||"Research Kundali"):"No active Research Kundali";
    renderChart(current);renderVarga();
    $("#jaBcaStatus",overlay).textContent=current?"Chart context connected":"No chart is currently registered";
  }
  function renderChart(chart){
    var stage=$("#jaBcaChartStage",overlay);stage.replaceChildren();
    if(chart){
      var source=document.querySelector('[data-ja-transit-chart-prefix="'+CSS.escape(chart.id)+'"]');
      if(source){var clone=source.cloneNode(true);clone.removeAttribute("id");clone.querySelectorAll("[id]").forEach(function(n){n.removeAttribute("id");});clone.querySelectorAll("button,input,select").forEach(function(n){n.remove();});clone.style.display="block";clone.style.maxWidth="100%";clone.style.maxHeight="100%";stage.appendChild(clone);return;}
    }
    stage.innerHTML='<div class="ja-bca-chart-placeholder"><span>✧</span><b>Chart preview area</b><small>'+(chart?"Chart rendering will appear here":"Generate or select a Research Kundali")+'</small></div>';
  }
  function renderVarga(){if(!overlay)return;var v=vargas.find(function(x){return x[0]===activeVarga;});$("#jaBcaVargaNote",overlay).textContent=activeVarga+" · "+(v?v[1]:"Divisional chart");}
  function selectSection(id){activeSection=id;var s=sections.find(function(x){return x.id===id;})||sections[0];if(!overlay)return;overlay.querySelectorAll("[data-section]").forEach(function(b){b.classList.toggle("active",b.dataset.section===s.id);});$("#jaBcaSectionContent",overlay).innerHTML='<div class="ja-bca-section-heading"><span>ANALYSIS MODULE</span><h2>'+esc(s.title)+'</h2><p>'+esc(s.subtitle)+'</p></div><div class="ja-bca-empty-state"><div class="ja-bca-empty-icon">✧</div><h3>'+esc(s.title)+'</h3><p>This section is ready for its chart-specific analysis module. It will use the selected Research Kundali and '+esc(activeVarga)+' divisional context.</p><small>Analysis calculations will be connected to the existing Jupiter Astro research engine.</small></div>';}
  function open(){if(!user()){showLogin();return;}if(!overlay)build();overlay.hidden=false;sync();document.body.classList.add("ja-bca-open");}
  function close(){if(!overlay)return;overlay.hidden=true;document.body.classList.remove("ja-bca-open");}
  function toggle(){if(overlay&&!overlay.hidden)close();else open();}
  document.addEventListener("keydown",function(e){if(e.key==="Escape"&&overlay&&!overlay.hidden){e.preventDefault();e.stopImmediatePropagation();close();return;}if(e.key.toLowerCase()!=="b"||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||e.repeat||e.isComposing||editingTarget(e.target))return;e.preventDefault();e.stopPropagation();toggle();},true);
  window.addEventListener("ja-transit-charts-changed",sync);
  window.addEventListener("ja-auth-state-changed",function(e){if(!(e&&e.detail&&e.detail.user))close();});
  window.JABirthChartAnalysis={open:open,close:close,toggle:toggle,isOpen:function(){return !!overlay&&!overlay.hidden;},sync:sync};
})();
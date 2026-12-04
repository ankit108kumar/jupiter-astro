/* Jupiter Astro — Lagna Analysis window */
(function(){
  "use strict";
  if(window.JALagnaAnalysis)return;
  const sections=[
    {id:"identification",n:"01",title:"Lagna Identification",sub:"Ascendant sign, longitude and lunar divisions",items:[
      ["Lagna Sign","Rising sign and its fundamental classification.",["Ascendant sign","Sign lord","Element","Modality"]],
      ["Lagna Degree","Exact ecliptic longitude of the Ascendant.",["Degree · minute · second","Absolute longitude"]],
      ["Lagna Nakshatra","Lunar mansion occupied by the Ascendant.",["Nakshatra","Pada","Nakshatra lord","Pada Navamsa"]],
      ["Lagna Navamsa","Navamsa sign rising from the Ascendant degree.",["Navamsa sign","Navamsa sign lord"]]
    ]},
    {id:"lord",n:"02",title:"Lagna Lord Analysis",sub:"Condition, dignity, strength and planetary relationships",items:[
      ["Lagna Lord","Functional role of the planet ruling the Ascendant.",["Planet identity","Houses owned","Natural benefic / malefic nature","Functional benefic / malefic nature","Chara Karaka status"]],
      ["Lagna Lord Placement","Natal placement and motion of the Ascendant lord.",["House and sign","Exact longitude","Nakshatra and Pada","Direct / retrograde"]],
      ["Lagna Lord Dignity","Rashi dignity and cancellation conditions.",["Exalted / debilitated / own / Mooltrikona","Friend / neutral / enemy sign","Neecha Bhanga conditions"]],
      ["Lagna Lord SAV & BAV","Ashtakavarga contributions for the occupied sign.",["SAV of occupied sign","BAV of Lagna lord","BAV of Jupiter"]],
      ["Lagna Lord Dig Bala","Directional strength, assessed independently of Shadbala.",["Maximum / zero / intermediate","Directional reference","Dig Bala value (if calculated)"]],
      ["Lagna Lord Combustion","Proximity to the Sun using applicable planetary thresholds.",["Combustion status","Angular distance from Sun","Applicable threshold"]],
      ["Lagna Lord Aspects","Planetary aspects received and cast by the Lagna lord.",["Aspects received","Aspects cast","Influencing planets and their nature"]],
      ["Conjunctions","Planets sharing the Lagna lord's sign and their proximity.",["Conjoining planets","Natural / functional nature","Degree difference","Graha Yuddha, if applicable"]],
      ["Dispositor","Condition of the planet ruling the sign occupied by the Lagna lord.",["Dispositor identity","Sign and house","Dignity and condition","Aspects and conjunctions"]],
      ["Dispositor Chain","Trace the chain of sign dispositors to its endpoint.",["Complete dispositor chain","Dignity and placement at each link","Final dispositor / mutual dispositorship"]]
    ]},
    {id:"occupants",n:"03",title:"Planets Occupying Lagna",sub:"Influence of planets placed in the first house",items:[
      ["Planets in Lagna","Identity and natal condition of each Ascendant occupant.",["Planet identity","Natural benefic / malefic nature","Sign dignity","House ownership and functional nature","Chara Karaka status","Degree and Nakshatra / Pada"]],
      ["Occupant Dig Bala","Directional strength for each occupant, without using Shadbala.",["Maximum / zero / intermediate","Directional reference","Dig Bala value (if calculated)"]],
      ["Occupant Aspects & Conjunctions","Aspects to and from occupants, plus close conjunctions.",["Aspects received and cast","Conjoining planets","Benefic / malefic influences","Graha Yuddha, if applicable"]]
    ]},
    {id:"divisional",n:"04",title:"Divisional Confirmation",sub:"D9 and D10 assessment of the Lagna lord",items:[
      ["D9 · Navamsa Confirmation","Cross-check the Lagna lord's dignity and relationships in Navamsa.",["Navamsa sign and dignity","House placement","Conjunctions and aspects","Dispositor and overall condition"]],
      ["D10 · Dashamsha Confirmation","Assess the Lagna lord's condition in the career divisional chart.",["Dashamsha sign and dignity","House placement","Conjunctions and aspects","Dispositor and overall condition"]]
    ]},
    {id:"timing",n:"05",title:"Dasha & Transit",sub:"Time-based activation of the Ascendant and its lord",items:[
      ["Dasha Connection","Relationship of running Mahadasha and Antardasha lords to the Lagna.",["MD / AD lords","Relationship with Lagna and Lagna lord","Placement and house ownership","Conjunctions and aspects"]],
      ["Transit Influence","Major transits influencing the Ascendant, its lord and occupants.",["Transits over / aspecting Lagna","Transits over / aspecting Lagna lord","Influence on Lagna occupants","Jupiter, Saturn, Rahu and Ketu connections"]]
    ]}
  ];
  const $=id=>document.getElementById(id);
  const count=sections.reduce((n,s)=>n+s.items.length,0);
  const fieldCount=sections.reduce((n,s)=>n+s.items.reduce((m,i)=>m+i[2].length,0),0);
  let overlay,windowEl,main,active="identification",maximized=false,previousFocus=null;
  function esc(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
  function sectionMarkup(s){
    const cards=s.items.map((item,i)=>'<article class="ja-lagna-card"><div class="ja-lagna-card-head"><span class="ja-lagna-card-index">'+String(i+1).padStart(2,"0")+'</span><div><h3>'+esc(item[0])+'</h3><p>'+esc(item[1])+'</p></div></div>'+item[2].map(label=>'<div class="ja-lagna-field"><span class="ja-lagna-field-label">'+esc(label)+'</span><span class="ja-lagna-pending">Awaiting chart data</span></div>').join("")+'</article>').join("");
    return '<section class="ja-lagna-section" id="ja-lagna-section-'+s.id+'"><button class="ja-lagna-section-head" type="button" data-section-toggle="'+s.id+'" aria-expanded="'+(s.id==="identification"||s.id==="lord")+'"><span class="ja-lagna-section-title"><span class="ja-lagna-section-number">'+s.n+'</span><span><strong>'+esc(s.title)+'</strong><small>'+esc(s.sub)+'</small></span></span><span class="ja-lagna-chevron">⌄</span></button><div class="ja-lagna-cards" '+(s.id==="identification"||s.id==="lord"?"":"hidden")+'>'+cards+'</div></section>';
  }
  function build(){
    overlay=document.createElement("div");overlay.id="jaLagnaOverlay";overlay.hidden=true;
    overlay.innerHTML='<section class="ja-lagna-window" role="dialog" aria-modal="true" aria-labelledby="jaLagnaTitle"><header class="ja-lagna-titlebar"><div class="ja-lagna-dots"><button class="close" type="button" data-close aria-label="Close"></button><button class="min" type="button" data-minimize aria-label="Minimize"></button><button class="max" type="button" data-maximize aria-label="Toggle maximize"></button></div><div class="ja-lagna-window-title"><img src="/favicon.svg" alt="" class="ja-lagna-title-favicon"> <span>Jupiter Astro · Lagna Analysis</span></div><div class="ja-lagna-titlebar-right"><button class="ja-lagna-icon-btn" type="button" data-info aria-label="Analysis information" title="Information">i</button><button class="ja-lagna-icon-btn" type="button" data-copy aria-label="Copy analysis outline" title="Copy analysis outline">▢</button><button class="ja-lagna-icon-btn" type="button" data-maximize aria-label="Toggle full screen" title="Toggle full screen">⛶</button><button class="ja-lagna-icon-btn" type="button" data-print aria-label="Print analysis" title="Print">▤</button></div></header><div class="ja-lagna-body"><aside class="ja-lagna-sidebar"><div class="ja-lagna-sidebrand"><span>Lagna Analysis</span></div><div class="ja-lagna-side-label">Research Kundali</div><div class="ja-lagna-chart-picker"><label for="jaLagnaChartSelect">Select chart</label><select id="jaLagnaChartSelect" aria-label="Select Research Kundali"><option value="">No active Research Kundali</option></select><div class="ja-lagna-chart-current" id="jaLagnaChartCurrent">Waiting for a connected Kundali</div></div><div class="ja-lagna-sidebar-note"><strong>'+count+'</strong><small>parameters · '+fieldCount+' defined data points</small></div></aside><main class="ja-lagna-content"><div class="ja-lagna-top"><div class="ja-lagna-topline"><div><div class="ja-lagna-eyebrow">Comprehensive chart assessment</div><h1 class="ja-lagna-heading" id="jaLagnaTitle">Lagna Analysis</h1><p class="ja-lagna-subtitle">Ascendant, its lord, occupants, divisional confirmation and timing</p></div></div><nav class="ja-lagna-mobile-nav">'+sections.map(s=>'<button type="button" data-jump="'+s.id+'" class="'+(s.id==="identification"?"active":"")+'">'+esc(s.title)+'</button>').join("")+'</nav></div><div class="ja-lagna-main"><div class="ja-lagna-summary-grid"><div class="ja-lagna-summary"><div class="ja-lagna-summary-label">◉ &nbsp;Ascendant</div><div class="ja-lagna-summary-value" data-summary="lagna">Awaiting chart data</div><div class="ja-lagna-summary-hint">Sign · degree · Nakshatra</div></div><div class="ja-lagna-summary"><div class="ja-lagna-summary-label">✧ &nbsp;Lagna Lord</div><div class="ja-lagna-summary-value" data-summary="lord">Awaiting chart data</div><div class="ja-lagna-summary-hint">Placement · dignity · condition</div></div><div class="ja-lagna-summary"><div class="ja-lagna-summary-label">▦ &nbsp;Chart context</div><div class="ja-lagna-summary-value">Birth chart required</div><div class="ja-lagna-summary-hint">D1 · D9 · D10 · Dasha</div></div></div><div class="ja-lagna-method"><div><strong>Analysis methodology</strong><p>Each factor is displayed independently; no composite score is imposed.</p></div><div class="ja-lagna-chips"><span class="ja-lagna-chip">D1 · Rashi</span><span class="ja-lagna-chip">D9 · Navamsa</span><span class="ja-lagna-chip">D10 · Dashamsha</span></div></div>'+sections.map(sectionMarkup).join("")+'<div class="ja-lagna-foot"><span>Dig Bala is assessed separately; Shadbala is not included.</span><span>Press P to close · Esc to dismiss</span></div></div></main></div></section>';
    document.body.appendChild(overlay);windowEl=overlay.querySelector(".ja-lagna-window");main=overlay.querySelector(".ja-lagna-content");
    overlay.addEventListener("click",e=>{
      const close=e.target.closest("[data-close]");if(close){closeWindow();return;}
      if(e.target===overlay){closeWindow();return;}
      const toggle=e.target.closest("[data-section-toggle]");if(toggle){const body=toggle.nextElementSibling;const expanded=toggle.getAttribute("aria-expanded")==="true";toggle.setAttribute("aria-expanded",String(!expanded));body.hidden=expanded;return;}
      const jump=e.target.closest("[data-jump]");if(jump){jumpTo(jump.dataset.jump);return;}
      if(e.target.closest("[data-print]"))window.print();
      if(e.target.closest("[data-copy]"))copyOutline();
      if(e.target.closest("[data-info]"))showInfo();
      if(e.target.closest("[data-maximize]"))toggleMaximize();
      if(e.target.closest("[data-chart-select]"))return;
      if(e.target.closest("[data-minimize]"))closeWindow();
    });
    const chartSelect=overlay.querySelector("#jaLagnaChartSelect");
    if(chartSelect)chartSelect.addEventListener("change",function(){
      const registry=window.JupiterTransitTimelineCharts;
      if(registry&&typeof registry.setActive==="function")registry.setActive(chartSelect.value,true);
      syncChartSelector();
    });
    overlay.addEventListener("keydown",e=>{if(e.key==="Tab"){const f=overlay.querySelectorAll('button:not([disabled])');if(!f.length)return;const first=f[0],last=f[f.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}}});
  }
  function syncChartSelector(){
    if(!overlay)return;
    const select=$("jaLagnaChartSelect"),current=$("jaLagnaChartCurrent");
    const registry=window.JupiterTransitTimelineCharts;
    const charts=registry&&typeof registry.getCharts==="function"?registry.getCharts():[];
    const activeId=registry&&typeof registry.getActiveId==="function"?registry.getActiveId():"";
    if(!select||!current)return;
    const label=overlay.querySelector(".ja-lagna-chart-picker label");
    select.replaceChildren();
    if(!charts.length){
      select.hidden=true;
      if(label)label.hidden=true;
      current.hidden=false;
      current.textContent="No active Research Kundali";
      return;
    }
    const selected=charts.find(chart=>chart.id===activeId)||charts[0];
    if(charts.length>1){
      if(label)label.hidden=false;
      select.hidden=false;
      charts.forEach(chart=>{
        const option=document.createElement("option");option.value=chart.id;option.textContent=chart.title;select.appendChild(option);
      });
      select.disabled=false;
      select.value=selected.id;
      current.hidden=true;
    }else{
      if(label)label.hidden=true;
      select.hidden=true;
      current.hidden=false;
      current.textContent=selected.title||"Research Kundali";
    }
  }
  function jumpTo(id){
    const target=$("ja-lagna-section-"+id);if(!target)return;active=id;
    const toggle=target.querySelector("[data-section-toggle]");if(toggle.getAttribute("aria-expanded")!=="true"){toggle.click();}
    overlay.querySelectorAll("[data-jump]").forEach(b=>b.classList.toggle("active",b.dataset.jump===id));
    target.scrollIntoView({behavior:"smooth",block:"start"});
  }
  function toggleMaximize(){maximized=!maximized;windowEl.classList.toggle("is-maximized",maximized);}
  function copyOutline(){const value=["Jupiter Astro — Lagna Analysis",...sections.map(s=>s.title+"\n"+s.items.map(x=>"• "+x[0]+": "+x[2].join("; ")).join("\n"))].join("\n\n");if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(value).then(()=>toast("Analysis outline copied")).catch(()=>fallbackCopy(value));else fallbackCopy(value);}
  function fallbackCopy(value){const t=document.createElement("textarea");t.value=value;t.style.position="fixed";t.style.opacity="0";document.body.appendChild(t);t.select();try{document.execCommand("copy");toast("Analysis outline copied")}catch(e){toast("Copy unavailable")}t.remove();}
  function showInfo(){toast("21 parameters across D1, D9, D10, Dasha and transit. Dig Bala is assessed independently; Shadbala is excluded.");}
  function toast(message){let el=overlay.querySelector(".ja-lagna-toast");if(!el){el=document.createElement("div");el.className="ja-lagna-toast";overlay.appendChild(el);}el.textContent=message;el.hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>{el.hidden=true},3200);}
  function open(){if(!overlay)build();syncChartSelector();previousFocus=document.activeElement;overlay.hidden=false;document.body.style.overflow="hidden";const close=overlay.querySelector("[data-close]");if(close)close.focus();}
  function closeWindow(){if(!overlay||overlay.hidden)return;overlay.hidden=true;document.body.style.overflow="";if(maximized){maximized=false;windowEl.classList.remove("is-maximized")}if(previousFocus&&previousFocus.focus)previousFocus.focus();}
  function toggle(){if(!overlay||overlay.hidden)open();else closeWindow();}
  function setData(data){
    if(!overlay)build();data=data||{};
    const values={lagna:data.lagna||data.ascendant,lord:data.lagnaLord||data.lord};
    Object.keys(values).forEach(key=>{const node=overlay.querySelector('[data-summary="'+key+'"]');if(node&&values[key])node.textContent=String(values[key]);});
    if(data.fields&&typeof data.fields==="object")Object.keys(data.fields).forEach(key=>{
      const node=overlay.querySelector('[data-field="'+key+'"]');if(node)node.textContent=String(data.fields[key]);
    });
  }
  window.addEventListener("ja-transit-charts-changed",syncChartSelector);
  document.addEventListener("keydown",e=>{
    const t=e.target,editing=t&&(t.isContentEditable||(t.closest&&t.closest('input,textarea,select,[contenteditable="true"],[role="textbox"]')));
    if(editing||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||e.repeat||e.isComposing)return;
    if(String(e.key).toLowerCase()==="p"){e.preventDefault();e.stopPropagation();toggle();}
    else if(e.key==="Escape"&&overlay&&!overlay.hidden){e.preventDefault();e.stopPropagation();closeWindow();}
  },true);
  const btn=document.getElementById("jaLagnaOpenBtn");if(btn)btn.addEventListener("click",open);
  window.JALagnaAnalysis={open,close:closeWindow,toggle,setData,isOpen:()=>!!overlay&&!overlay.hidden,sections};
})();
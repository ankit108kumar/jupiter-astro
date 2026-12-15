/* Jupiter Astro · Astrologer's Notes (N shortcut) · browser-local only */
(function(){
"use strict";if(window.JAAstrologerNotes)return;
var KEY="ja-astrologer-notes-v1",overlay=null,win=null,editor=null,notes=[],currentId=null,sidebarOpen=true,drag=null,maximized=false,saveTimer=null;
var $=function(s,r){return(r||document).querySelector(s);};
function esc(v){return String(v==null?"":v).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c];});}
function user(){return window.jaAuthUser||(window.firebaseAuth&&window.firebaseAuth.currentUser)||null;}
function editingTarget(t){return!!(t&&(t.isContentEditable||(t.closest&&t.closest("input,textarea,select,[contenteditable='true'],[role='textbox']"))));}
function load(){try{var x=JSON.parse(localStorage.getItem(KEY)||"[]");notes=Array.isArray(x)?x.filter(function(n){return n&&n.id&&typeof n.content==="string";}):[];}catch(e){notes=[];}}
function persist(){try{localStorage.setItem(KEY,JSON.stringify(notes));status("Saved locally");}catch(e){status("Local storage is full or unavailable");}}
function status(s){var n=$("#jaNotesSaveStatus",overlay);if(n)n.textContent=s;}
function current(){return notes.find(function(n){return n.id===currentId;})||null;}
function build(){
 overlay=document.createElement("div");overlay.id="jaAstrologerNotesOverlay";overlay.className="ja-notes-overlay";overlay.hidden=true;
 overlay.innerHTML='<section class="ja-notes-window" role="dialog" aria-label="Astrologer’s Note"><header class="ja-notes-titlebar" data-drag><div class="ja-notes-dots"><button data-action="close" title="Close">×</button><button data-action="minimize" title="Minimize">−</button><button data-action="maximize" title="Maximize">□</button></div><strong>✦ Astrologer’s Note</strong><div class="ja-notes-head-actions"><button data-action="sidebar" title="Show or hide notes list">☷</button><button data-action="new" class="primary">＋ New note</button></div></header><div class="ja-notes-layout"><aside class="ja-notes-sidebar"><div class="ja-notes-side-head"><b>My Notes</b><input id="jaNotesSearch" placeholder="Search notes…"></div><div class="ja-notes-filters"><button data-filter="all" class="active">All</button><button data-filter="linked">Chart-linked</button><button data-filter="independent">Independent</button></div><div class="ja-notes-list" id="jaNotesList"></div></aside><main class="ja-notes-main"><div class="ja-notes-empty" id="jaNotesEmpty"><span>✧</span><h3>Your research notes</h3><p>Create a chart-linked note or an independent note.</p><button data-action="new" class="primary">Create a note</button></div><div class="ja-notes-editor-wrap" id="jaNotesEditorWrap" hidden><div class="ja-notes-note-head"><input id="jaNotesTitle" placeholder="Untitled note"><div class="ja-notes-association" id="jaNotesAssociation"></div></div><div class="ja-notes-toolbar" role="toolbar" aria-label="Text formatting"><button data-cmd="bold" title="Bold (Ctrl+B)"><b>B</b></button><button data-cmd="italic" title="Italic (Ctrl+I)"><i>I</i></button><button data-cmd="underline" title="Underline (Ctrl+U)"><u>U</u></button><button data-cmd="strikeThrough" title="Strikethrough"><s>S</s></button><i></i><button data-cmd="formatBlock" data-value="h2">H2</button><button data-cmd="formatBlock" data-value="h3">H3</button><button data-cmd="formatBlock" data-value="p">¶</button><i></i><button data-cmd="insertUnorderedList">• List</button><button data-cmd="insertOrderedList">1. List</button><button data-cmd="justifyLeft">⇤</button><button data-cmd="justifyCenter">↔</button><button data-cmd="justifyRight">⇥</button><i></i><label class="ja-notes-color">A<input type="color" id="jaNotesColor" value="#60462f" title="Text colour"></label><button data-action="table">▦ Table</button><button data-cmd="undo">↶</button><button data-cmd="redo">↷</button><button data-cmd="removeFormat">Clear</button></div><div id="jaNotesEditor" class="ja-notes-editor" contenteditable="true" spellcheck="true" role="textbox" aria-multiline="true"></div><footer class="ja-notes-editor-foot"><span id="jaNotesSaveStatus">Saved locally</span><div><button data-action="delete" class="danger">Delete note</button></div></footer></div></main></div></section>';
 document.body.appendChild(overlay);win=$(".ja-notes-window",overlay);editor=$("#jaNotesEditor",overlay);
 overlay.addEventListener("click",click);overlay.addEventListener("input",input);overlay.addEventListener("change",change);
 var handle=$("[data-drag]",overlay);handle.addEventListener("pointerdown",startDrag);window.addEventListener("pointermove",moveDrag);window.addEventListener("pointerup",function(){drag=null;});
}
function startDrag(e){if(e.target.closest("button,input,select"))return;drag={x:e.clientX-win.offsetLeft,y:e.clientY-win.offsetTop};}
function moveDrag(e){if(!drag||maximized)return;win.style.left=Math.max(0,Math.min(innerWidth-win.offsetWidth,e.clientX-drag.x))+"px";win.style.top=Math.max(0,Math.min(innerHeight-60,e.clientY-drag.y))+"px";win.style.transform="none";}
function click(e){
 var b=e.target.closest("[data-action]");if(b){var a=b.dataset.action;if(a==="close"||a==="minimize"){close();return;}if(a==="maximize"){maximized=!maximized;win.classList.toggle("is-maximized",maximized);return;}if(a==="sidebar"){sidebarOpen=!sidebarOpen;win.classList.toggle("sidebar-hidden",!sidebarOpen);return;}if(a==="new"){newNote();return;}if(a==="delete"){deleteNote();return;}if(a==="table"){insertTable();return;}if(a==="association"){editAssociation();return;}}
 var cmd=e.target.closest("[data-cmd]");if(cmd){e.preventDefault();editor.focus();document.execCommand(cmd.dataset.cmd,false,cmd.dataset.value||null);scheduleSave();}
 var f=e.target.closest("[data-filter]");if(f){overlay.querySelectorAll("[data-filter]").forEach(function(x){x.classList.toggle("active",x===f);});renderList(f.dataset.filter);return;}
 var item=e.target.closest("[data-note-id]");if(item){selectNote(item.dataset.noteId);}
 if(e.target===overlay)close();
}
function input(e){if(e.target.id==="jaNotesSearch"){renderList(activeFilter());return;}if(e.target.id==="jaNotesTitle"||e.target.id==="jaNotesEditor")scheduleSave();}
function change(e){
 if(e.target.id==="jaNotesColor"){editor.focus();document.execCommand("foreColor",false,e.target.value);scheduleSave();return;}
 if(e.target.matches("[data-ja-note-chart-select]")){
  var n=current(),id=e.target.value,r=window.JupiterTransitTimelineCharts,cs=r&&r.getCharts?r.getCharts():[],chart=cs.find(function(c){return c.id===id;});
  if(!n)return;
  n.type=chart?"linked":"independent";n.chartId=chart?chart.id:null;n.chartTitle=chart?chart.title:"";
  n.updatedAt=Date.now();persist();renderAssociation(n);renderList(activeFilter());
 }
 if(e.target.matches("[data-ja-note-varga-select]")){
  var note=current();if(!note)return;note.varga=e.target.value||"D1";note.updatedAt=Date.now();persist();renderList(activeFilter());
 }
}
function activeFilter(){var f=$(".ja-notes-filters .active",overlay);return f?f.dataset.filter:"all";}
function renderList(filter){var list=$("#jaNotesList",overlay),q=($("#jaNotesSearch",overlay).value||"").toLowerCase();list.innerHTML="";notes.filter(function(n){return(filter==="all"||(filter==="linked"&&n.type==="linked")||(filter==="independent"&&n.type!=="linked"))&&(!q||(n.title+" "+n.content).toLowerCase().includes(q));}).sort(function(a,b){return b.updatedAt-a.updatedAt;}).forEach(function(n){var b=document.createElement("button");b.type="button";b.className="ja-notes-item"+(n.id===currentId?" active":"");b.dataset.noteId=n.id;b.innerHTML='<b>'+esc(n.title||"Untitled note")+'</b><small>'+(n.type==="linked"?"↗ "+esc(n.chartTitle||"Linked chart")+" · "+esc(n.varga||"D1"):"Independent")+'</small><time>'+new Date(n.updatedAt).toLocaleDateString("en-GB")+'</time>';list.appendChild(b);});}
function renderAssociation(n){
 var host=$("#jaNotesAssociation",overlay);if(!host)return;
 var r=window.JupiterTransitTimelineCharts,cs=r&&r.getCharts?r.getCharts():[];
 var options='<option value="">Independent note</option>'+cs.map(function(c){return '<option value="'+esc(c.id)+'"'+(n.type==="linked"&&n.chartId===c.id?' selected':'')+'>'+esc(c.title||"Untitled chart")+'</option>';}).join("");
 var vargas=["D1","D2","D3","D4","D7","D9","D10","D12","D16","D20","D24","D27","D30","D40","D45","D60"],v=n.varga||"D1";
 if(vargas.indexOf(v)<0)vargas.push(v);
 host.innerHTML='<label class="ja-notes-association-label">Chart <select data-ja-note-chart-select aria-label="Associate note with chart">'+options+'</select></label><label class="ja-notes-association-label">Varga <select data-ja-note-varga-select aria-label="Select divisional chart">'+vargas.map(function(x){return '<option value="'+x+'"'+(x===v?' selected':'')+'>'+x+'</option>';}).join("")+'</select></label>';
}
function showEditor(show){$("#jaNotesEmpty",overlay).hidden=show;$("#jaNotesEditorWrap",overlay).hidden=!show;}
function selectNote(id){var n=notes.find(function(x){return x.id===id;});if(!n)return;saveNow();currentId=id;$("#jaNotesTitle",overlay).value=n.title||"";editor.innerHTML=n.content||"";renderAssociation(n);showEditor(true);renderList(activeFilter());status("Saved locally");}
function newNote(){saveNow();var id="note-"+Date.now()+"-"+Math.random().toString(36).slice(2,8);var n={id:id,title:"",content:"",type:"independent",chartId:null,chartTitle:"",varga:"D1",createdAt:Date.now(),updatedAt:Date.now()};notes.push(n);currentId=id;persist();selectNote(id);$("#jaNotesTitle",overlay).focus();renderList(activeFilter());}
function scheduleSave(){status("Saving…");clearTimeout(saveTimer);saveTimer=setTimeout(saveNow,450);}
function saveNow(){if(!overlay||!currentId)return;var n=current();if(!n)return;n.title=$("#jaNotesTitle",overlay).value.trim()||"Untitled note";n.content=editor.innerHTML;n.updatedAt=Date.now();persist();renderList(activeFilter());}
function deleteNote(){var n=current();if(!n)return;if(!window.confirm('Delete "'+(n.title||"Untitled note")+'"? This cannot be undone.'))return;notes=notes.filter(function(x){return x.id!==currentId;});currentId=null;persist();showEditor(false);renderList(activeFilter());}
function insertTable(){editor.focus();var rows=parseInt(prompt("Number of rows (including header):","3"),10),cols=parseInt(prompt("Number of columns:","3"),10);if(!Number.isFinite(rows)||!Number.isFinite(cols)||rows<1||cols<1||rows>20||cols>12)return;var html='<table class="ja-notes-table"><tbody>';for(var r=0;r<rows;r++){html+="<tr>";for(var c=0;c<cols;c++)html+=(r===0?"<th>":"<td>")+(r===0?"Header":"Cell")+(r===0?"</th>":"</td>");html+="</tr>";}html+="</tbody></table><p><br></p>";document.execCommand("insertHTML",false,html);scheduleSave();}

function open(){if(!user()){var t=document.createElement("div");t.className="ja-notes-toast";t.textContent="Please sign in to open Astrologer’s Notes.";document.body.appendChild(t);setTimeout(function(){t.remove();},3200);return;}if(!overlay)build();load();overlay.hidden=false;renderList(activeFilter());if(currentId&&notes.some(function(n){return n.id===currentId;}))selectNote(currentId);else showEditor(false);}
function close(){if(!overlay)return;saveNow();overlay.hidden=true;}
function toggle(){if(overlay&&!overlay.hidden)close();else open();}
document.addEventListener("keydown",function(e){if(e.key==="Escape"&&overlay&&!overlay.hidden){e.preventDefault();e.stopImmediatePropagation();close();return;}if(e.key.toLowerCase()!=="n"||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||e.repeat||e.isComposing||editingTarget(e.target))return;e.preventDefault();e.stopPropagation();toggle();},true);
window.addEventListener("ja-auth-state-changed",function(e){if(!(e&&e.detail&&e.detail.user))close();});
window.JAAstrologerNotes={open:open,close:close,toggle:toggle,isOpen:function(){return!!overlay&&!overlay.hidden;},refresh:function(){if(overlay&&!overlay.hidden){load();renderList(activeFilter());}}};
})();
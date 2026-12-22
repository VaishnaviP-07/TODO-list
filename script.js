/* Rose task planner: local CRUD, filtering and accessible browser controls. */
"use strict";
const STORAGE_KEY="rose.tasks.v1";
const CATEGORIES=["Personal","Work","Study"];
const PRIORITIES=["Low","Medium","High"];
const FILTERS=["all","today","upcoming","overdue","completed",...CATEGORIES];
const TITLES={all:"All tasks",today:"Today",upcoming:"Upcoming",overdue:"Overdue",completed:"Completed",Personal:"Personal",Work:"Work",Study:"Study"};
function dateKey(date=new Date()){
  return date.getFullYear()+"-"+String(date.getMonth()+1).padStart(2,"0")+"-"+String(date.getDate()).padStart(2,"0");
}
function validDate(value){
  if(value==="")return true;
  if(typeof value!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
  const d=new Date(value+"T00:00:00Z");
  return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===value&&value>="0001-01-01";
}
function validateTask(input){
  const title=typeof input.title==="string"?input.title.trim():"";
  const description=typeof input.description==="string"?input.description.trim():"";
  const errors={title:!title?"Enter a task name.":title.length>100?"Use no more than 100 characters.":"",description:description.length>500?"Use no more than 500 characters.":"",category:CATEGORIES.includes(input.category)?"":"Select a valid category.",priority:PRIORITIES.includes(input.priority)?"":"Select a valid priority.",due:validDate(input.due)?"":"Enter a valid due date."};
  return {errors,valid:Object.values(errors).every(e=>!e),value:{title,description,category:input.category,priority:input.priority,due:input.due}};
}
function createTask(input,id,created=Date.now()){
  const check=validateTask(input);if(!check.valid)throw new Error(Object.values(check.errors).find(Boolean));
  return {...check.value,id,created,completed:false};
}
function editTask(tasks,id,changes){
  const check=validateTask(changes);if(!check.valid)throw new Error(Object.values(check.errors).find(Boolean));
  if(!tasks.some(t=>t.id===id))throw new Error("This task no longer exists.");
  return tasks.map(t=>t.id===id?{...t,...check.value}:t);
}
function completeTask(tasks,id,completed){return tasks.map(t=>t.id===id?{...t,completed:Boolean(completed)}:t);}
function deleteTask(tasks,id){return tasks.filter(t=>t.id!==id);}
function clearCompleted(tasks){return tasks.filter(t=>!t.completed);}
function sanitizeTasks(raw){
  if(!Array.isArray(raw))return [];
  const seen=new Set(),result=[];
  for(const t of raw){
    if(!t||typeof t.id!=="string"||!t.id||seen.has(t.id)||!Number.isFinite(t.created)||typeof t.completed!=="boolean")continue;
    const check=validateTask(t);if(!check.valid)continue;
    result.push({...check.value,id:t.id,created:t.created,completed:t.completed});seen.add(t.id);
  }
  return result;
}
function matchesFilter(t,filter,today){
  if(filter==="all")return true;
  if(filter==="completed")return t.completed;
  if(filter==="today")return !t.completed&&t.due===today;
  if(filter==="upcoming")return !t.completed&&!!t.due&&t.due>today;
  if(filter==="overdue")return !t.completed&&!!t.due&&t.due<today;
  return t.category===filter;
}
function visibleTasks(tasks,{filter="all",status="all",query="",sort="newest",today=dateKey()}={}){
  const q=query.trim().toLowerCase();
  const result=tasks.filter(t=>matchesFilter(t,filter,today)&&(status==="all"||(status==="completed"?t.completed:!t.completed))&&(!q||[t.title,t.description,t.category,t.priority].some(s=>s.toLowerCase().includes(q))));
  const byNew=(a,b)=>b.created-a.created;
  const rank={High:0,Medium:1,Low:2};
  return result.sort(sort==="due"?(a,b)=>(a.due||"9999-99-99").localeCompare(b.due||"9999-99-99")||byNew(a,b):sort==="priority"?(a,b)=>rank[a.priority]-rank[b.priority]||byNew(a,b):sort==="name"?(a,b)=>a.title.localeCompare(b.title)||byNew(a,b):byNew);
}
function stats(tasks){const done=tasks.filter(t=>t.completed).length;return {total:tasks.length,done,active:tasks.length-done,percent:tasks.length?Math.round(done/tasks.length*100):0};}
if(typeof module!=="undefined"&&module.exports)module.exports={dateKey,validDate,validateTask,createTask,editTask,completeTask,deleteTask,clearCompleted,sanitizeTasks,visibleTasks,stats,matchesFilter};
if(typeof document!=="undefined")document.addEventListener("DOMContentLoaded",init);

function init(){
  const $=id=>document.getElementById(id),all=s=>[...document.querySelectorAll(s)];
  let tasks=[],filter="all",editing=null,confirmWork=null,busy=false,storageOK=true,lastDay=dateKey();
  try{const raw=JSON.parse(localStorage.getItem(STORAGE_KEY)||"[]");tasks=sanitizeTasks(raw);localStorage.setItem(STORAGE_KEY,JSON.stringify(tasks));}
  catch{storageOK=false;$("storage-status").textContent="Session only — storage unavailable";}
  function toast(message,kind="success"){
    const node=document.createElement("div");node.className="toast";
    const icon=document.createElement("span");icon.textContent=kind==="error"?"!":kind==="info"?"i":"✓";icon.setAttribute("aria-hidden","true");
    const text=document.createElement("p");text.textContent=message;
    const close=document.createElement("button");close.type="button";close.textContent="×";close.setAttribute("aria-label","Dismiss notification");node.append(icon,text,close);
    const dialog=document.querySelector("dialog[open]");let zone=$("toasts");
    if(dialog){zone=dialog.querySelector(".dialog-toasts");if(!zone){zone=document.createElement("div");zone.className="dialog-toasts";zone.setAttribute("aria-live","polite");dialog.append(zone);}}
    zone.append(node);let timeout;
    const remove=()=>{if(node.classList.contains("leaving"))return;clearTimeout(timeout);node.classList.add("leaving");setTimeout(()=>node.remove(),200);};
    close.addEventListener("click",remove);timeout=setTimeout(remove,4300);
    while(zone.children.length>3)zone.firstElementChild.remove();
  }
  function persist(){
    try{localStorage.setItem(STORAGE_KEY,JSON.stringify(tasks));}
    catch{if(storageOK)toast("Local Storage unavailable. Changes are kept in this session only.","info");storageOK=false;$("storage-status").textContent="Session only — storage unavailable";}
  }
  const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
  async function action(button,label,work){
    if(busy)return;busy=true;const text=button.querySelector("span"),original=text.textContent;button.disabled=true;button.setAttribute("aria-busy","true");text.textContent=label;button.querySelector("i").hidden=false;
    const dialog=button.closest("dialog");dialog.querySelectorAll("[data-close]").forEach(b=>b.disabled=true);
    try{await delay(180);work();}
    catch(err){toast(err.message||"Something went wrong.","error");}
    finally{busy=false;button.disabled=false;button.setAttribute("aria-busy","false");text.textContent=original;button.querySelector("i").hidden=true;dialog.querySelectorAll("[data-close]").forEach(b=>b.disabled=false);}
  }
  function clearErrors(){for(const key of ["title","description","category","priority","due"])error(key,"");}
  function error(key,message){$(key+"-error").textContent=message;$("task-"+key).setAttribute("aria-invalid",String(Boolean(message)));}
  function closeMenu(){$("sidebar").classList.remove("open");$("menu-toggle").setAttribute("aria-expanded","false");}
  function setFilter(value){if(!FILTERS.includes(value))return;filter=value;$("search").value="";$("status-filter").value="all";closeMenu();render();}
  function openTask(task=null){
    if(busy)return;closeMenu();editing=task?.id||null;$("task-form").reset();clearErrors();
    $("dialog-title").textContent=task?"Edit task":"Create a task";$("dialog-intro").textContent=task?"Update your task details.":"Give your task a name and set its details.";$("task-submit").querySelector("span").textContent=task?"Save changes":"Create task";
    if(task){for(const key of ["title","description","category","priority","due"])$("task-"+key).value=task[key];}
    else if(CATEGORIES.includes(filter))$("task-category").value=filter;
    else if(filter==="today")$("task-due").value=dateKey();
    $("task-dialog").showModal();$("task-title").focus();
  }
  for(const id of ["side-add","main-add","empty-add"])$(id).addEventListener("click",()=>openTask());
  for(const key of ["title","description","category","priority","due"]){$("task-"+key).addEventListener("input",()=>error(key,""));}
  $("task-form").addEventListener("submit",e=>{
    e.preventDefault();if(busy)return;
    const input=Object.fromEntries(["title","description","category","priority","due"].map(key=>[key,$("task-"+key).value]));
    const check=validateTask(input);
    if($("task-due").validity.badInput){check.valid=false;check.errors.due="Enter a valid due date.";}
    for(const [key,msg] of Object.entries(check.errors))error(key,msg);
    if(!check.valid){const first=Object.keys(check.errors).find(key=>check.errors[key]);$("task-"+first).focus();toast("Please correct the highlighted fields.","error");return;}
    const id=editing;
    action($("task-submit"),id?"Saving…":"Creating…",()=>{
      if(id)tasks=editTask(tasks,id,check.value);
      else{const identifier=globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+Math.random().toString(36).slice(2);tasks=[createTask(check.value,identifier),...tasks];}
      persist();$("task-dialog").close();
      // Show the new task even if the former view was filtering it out.
      if(!id)setFilter("all");else render();
      toast(id?"Task updated successfully.":"Task created successfully.");
    });
  });
  function confirm(title,copy,label,work){
    if(busy)return;
    $("confirm-title").textContent=title;$("confirm-copy").textContent=copy;$("confirm-action").querySelector("span").textContent=label;confirmWork=work;$("confirm-dialog").showModal();
  }
  $("confirm-action").addEventListener("click",()=>{if(!confirmWork||busy)return;const work=confirmWork;action($("confirm-action"),"Removing…",()=>{work();persist();$("confirm-dialog").close();render();toast("Task list updated.");});});
  $("clear-completed").addEventListener("click",()=>{const count=stats(tasks).done;if(!count)return;confirm("Clear completed tasks?","This will permanently remove "+count+" completed task"+(count===1?"":"s")+". Your unfinished tasks will stay.","Clear completed",()=>{tasks=clearCompleted(tasks);});});
  all("[data-close]").forEach(b=>b.addEventListener("click",()=>{if(!busy)$(b.dataset.close).close();}));
  all("dialog").forEach(d=>{d.addEventListener("close",()=>{d.querySelector(".dialog-toasts")?.remove();if(d.id==="confirm-dialog")confirmWork=null;});d.addEventListener("cancel",e=>{if(busy)e.preventDefault();});d.addEventListener("click",e=>{if(e.target!==d||busy)return;const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close();});});
  function formatDate(value){return new Date(value+"T00:00:00Z").toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric",timeZone:"UTC"});}
  function tag(text,className){const span=document.createElement("span");span.className="tag "+className;span.textContent=text;return span;}
  function taskRow(task){
    const row=document.createElement("article");row.className="task"+(task.completed?" done":"");
    const check=document.createElement("input");check.type="checkbox";check.className="task-check";check.checked=task.completed;check.setAttribute("aria-label",(task.completed?"Mark incomplete: ":"Complete: ")+task.title);
    check.addEventListener("change",()=>{tasks=completeTask(tasks,task.id,check.checked);persist();render();toast(check.checked?"Task completed.":"Task reopened.");const next=[...$("task-list").querySelectorAll("input")].find(n=>n.dataset.taskId===task.id);next?.focus({preventScroll:true});});check.dataset.taskId=task.id;
    const body=document.createElement("div");body.className="task-body";
    const title=document.createElement("h3");title.textContent=task.title;body.append(title);
    if(task.description){const p=document.createElement("p");p.className="task-desc";p.textContent=task.description;body.append(p);}
    const meta=document.createElement("div");meta.className="meta";meta.append(tag(task.category,task.category.toLowerCase()),tag(task.priority+" priority",task.priority.toLowerCase()));
    if(task.due){const overdue=!task.completed&&task.due<dateKey();meta.append(tag(overdue?"Overdue · "+formatDate(task.due):"Due "+formatDate(task.due),overdue?"overdue":"due"));}
    body.append(meta);
    const actions=document.createElement("div");actions.className="task-actions";
    const edit=document.createElement("button");edit.type="button";edit.textContent="✎";edit.title="Edit task";edit.setAttribute("aria-label","Edit "+task.title);edit.addEventListener("click",()=>openTask(tasks.find(t=>t.id===task.id)));
    const remove=document.createElement("button");remove.type="button";remove.textContent="×";remove.title="Delete task";remove.setAttribute("aria-label","Delete "+task.title);remove.addEventListener("click",()=>confirm("Delete task?","Remove “"+task.title+"”? This cannot be undone.","Delete task",()=>{tasks=deleteTask(tasks,task.id);}));
    actions.append(edit,remove);row.append(check,body,actions);return row;
  }
  function render(){
    const today=dateKey(),s=stats(tasks);
    $("header-date").textContent=new Date().toLocaleDateString(undefined,{weekday:"short",month:"short",day:"numeric"});
    $("total-count").textContent=s.total;$("active-count").textContent=s.active;$("completed-count").textContent=s.done;
    $("progress-number").textContent=s.percent+"%";$("progress-ring").style.setProperty("--progress",s.percent+"%");$("progress-fill").style.width=s.percent+"%";$("progress-track").setAttribute("aria-valuenow",String(s.percent));
    $("progress-text").textContent=!s.total?"Ready to start.":s.active===0?"All tasks complete.":s.done+" of "+s.total+" completed.";
    $("progress-detail").textContent=!s.total?"Add your first task to begin.":s.active===0?"Your task list is up to date.":s.active+" task"+(s.active===1?"":"s")+" remaining.";
    all("[data-count]").forEach(n=>n.textContent=tasks.filter(t=>matchesFilter(t,n.dataset.count,today)).length);
    all("[data-filter]").forEach(b=>{const selected=b.dataset.filter===filter;b.classList.toggle("active",selected);b.setAttribute("aria-pressed",String(selected));});
    $("breadcrumb").textContent=TITLES[filter];$("list-title").textContent=TITLES[filter];
    const visible=visibleTasks(tasks,{filter,status:$("status-filter").value,query:$("search").value,sort:$("sort").value,today});
    $("list-count").textContent=visible.length+" task"+(visible.length===1?"":"s");
    $("clear-completed").disabled=!s.done;
    $("task-list").replaceChildren(...visible.map(taskRow));$("empty").hidden=visible.length!==0;
    const noTasks=!s.total;
    $("empty-title").textContent=noTasks?"Your list is clear.":"No matching tasks.";
    $("empty-copy").textContent=noTasks?"Add a task to get started.":"Try another filter or search, or add a new task.";
  }
  all("[data-filter]").forEach(b=>b.addEventListener("click",()=>setFilter(b.dataset.filter)));
  $("search").addEventListener("input",render);$("status-filter").addEventListener("change",render);$("sort").addEventListener("change",render);
  $("menu-toggle").addEventListener("click",()=>{const open=$("sidebar").classList.toggle("open");$("menu-toggle").setAttribute("aria-expanded",String(open));});
  document.addEventListener("click",e=>{if($("sidebar").classList.contains("open")&&!$("sidebar").contains(e.target)&&!$("menu-toggle").contains(e.target))closeMenu();});
  for(const id of ["help-button","shortcut-link"])$(id).addEventListener("click",()=>$("help-dialog").showModal());
  document.addEventListener("keydown",e=>{
    if(e.key==="Escape")closeMenu();
    if(document.querySelector("dialog[open]")||e.ctrlKey||e.metaKey||e.altKey||e.repeat||e.target.matches("input, textarea, select,[contenteditable]"))return;
    const k=e.key.toLowerCase();if(k==="n"){e.preventDefault();openTask();}else if(k==="/"){e.preventDefault();$("search").focus();}else if(["1","2","3"].includes(k)){e.preventDefault();setFilter({1:"all",2:"today",3:"completed"}[k]);}
  });
  function refreshDate(){if(dateKey()!==lastDay){lastDay=dateKey();render();}}
  window.addEventListener("focus",refreshDate);setInterval(refreshDate,60000);
  window.addEventListener("storage",e=>{if(e.key===STORAGE_KEY||e.key===null){try{tasks=sanitizeTasks(JSON.parse(localStorage.getItem(STORAGE_KEY)||"[]"));render();}catch{toast("Unable to sync tasks from the other tab.","error");}}});
  render();
}

const starterTasks = [
  ["Kitchen","🧁","daily",["Wash dishes","Wipe kitchen counters","Wipe stovetop","Sweep the floor","Take out trash"]],
  ["Living Room","🛋️","daily",["Tidy pillows and blankets","Put away clutter","Wipe coffee table","Quick floor pickup"]],
  ["Bathroom","🛁","daily",["Wipe bathroom sink","Quick toilet wipe","Hang fresh towels neatly"]],
  ["Bedroom","🧸","daily",["Make the bed","Put clothes away","Clear nightstand"]],
  ["Kids’ Shared Bedroom","🧸","daily",["Pick up and put away toys","Put shoes in their spot","Put dirty clothes in the hamper","Make both beds","Put books and games away","Clear the bedroom floor","Sweep the floor"]],
  ["Whole Home","🏡","daily",["Do one load of laundry","Quick 10-minute tidy"]],
  ["Kitchen","🧁","weekly",["Clean microwave inside","Mop kitchen floor","Clean out old fridge food","Wipe cabinet fronts"]],
  ["Living Room","🛋️","weekly",["Vacuum rugs and floors","Dust shelves and décor","Clean mirrors and glass"]],
  ["Bathroom","🛁","weekly",["Scrub shower and tub","Clean toilet thoroughly","Mop bathroom floor","Wash bath mats"]],
  ["Bedroom","🧸","weekly",["Change bed sheets","Dust furniture","Vacuum bedroom floor"]],
  ["Kids’ Shared Bedroom","🧸","weekly",["Wipe down shared surfaces","Dust furniture and shelves","Sweep the floor","Mop the floor","Change both beds’ sheets","Tidy toy bins and bookshelves"]],
  ["Laundry Room","🧺","weekly",["Wipe washer and dryer","Clean lint area","Sweep and mop"]],
  ["Whole Home","🏡","weekly",["Dust ceiling fans","Empty all small bins","Vacuum main areas"]],
  ["Kitchen","🧁","monthly",["Deep-clean oven","Deep-clean microwave","Clean refrigerator shelves and drawers","Wipe pantry shelves"]],
  ["Bathroom","🛁","monthly",["Wash shower curtain or liner","Deep-clean grout","Sort bathroom cabinets"]],
  ["Bedroom","🧸","monthly",["Wash pillows","Clean under the bed","Sort one drawer or closet shelf"]],
  ["Kids’ Shared Bedroom","🧸","monthly",["Clean under both beds","Sort and donate outgrown toys","Wipe baseboards and bedroom doors","Organize shared closet and drawers"]],
  ["Living Room","🛋️","monthly",["Vacuum under furniture","Wash throw blankets","Dust baseboards"]],
  ["Whole Home","🏡","monthly",["Wipe doors and light switches","Clean window tracks","Replace or clean air filters"]]
];
const STORE_KEY = "myHappyHome.v1";
const periodNames = {daily:"Daily tidy-up",weekly:"Weekly refresh",monthly:"Monthly deep clean"};
const periodNotes = {daily:"Fresh checkmarks every day",weekly:"A new list every week",monthly:"A fresh start each month"};
const kidChores = [
  {id:"layla",name:"Layla",age:"6-year-old challenge",color:"layla",chores:["Make your bed","Put dirty clothes in the hamper","Put shoes in their spot","Put toys into their bins","Put books and games away","Wipe a low surface with a damp cloth (grown-up prepares it)","Help sweep a small area with a child-size broom"]},
  {id:"nj",name:"NJ",age:"3-year-old helper challenge",color:"nj",chores:["Put toys into the toy bin","Put shoes by the bedroom door","Put dirty clothes in the hamper","Put board books in their basket","Put stuffed animals on the bed","Help put a pillow on the bed","Put blocks into their container"]}
];
let state = loadState();
let activePeriod = "daily";

function loadState(){
  try { const saved = JSON.parse(localStorage.getItem(STORE_KEY)); if(saved && Array.isArray(saved.tasks)) { const existing = new Set(saved.tasks.map(t=>t.id)); const additions = starterTasks.flatMap(([room,icon,period,names])=>names.map((name,i)=>({id:"starter-"+room+"-"+period+"-"+i,room,icon,period,name,custom:false}))).filter(t=>!existing.has(t.id)); saved.tasks.push(...additions); saved.checks = saved.checks || {}; saved.kidChecks = saved.kidChecks || {}; return saved; } } catch(e){}
  return {tasks:starterTasks.flatMap(([room,icon,period,names])=>names.map((name,i)=>({id:"starter-"+room+"-"+period+"-"+i,room,icon,period,name,custom:false}))),checks:{},kidChecks:{}};
}
function save(){localStorage.setItem(STORE_KEY,JSON.stringify(state));if(window.MyHappyHomeCloud)window.MyHappyHomeCloud.queueSave();}
function periodKey(period){
  const d=new Date(), y=d.getFullYear(), m=String(d.getMonth()+1).padStart(2,"0"), day=String(d.getDate()).padStart(2,"0");
  if(period==="daily") return y+"-"+m+"-"+day;
  if(period==="monthly") return y+"-"+m;
  const date=new Date(y,d.getMonth(),d.getDate()), weekday=(date.getDay()+6)%7; date.setDate(date.getDate()-weekday);
  return date.getFullYear()+"-"+String(date.getMonth()+1).padStart(2,"0")+"-"+String(date.getDate()).padStart(2,"0");
}
function checkKey(task){return task.id+"|"+periodKey(task.period);}
function isDone(task){return !!state.checks[checkKey(task)];}
function renderKidsChallenge(){
  const container=document.getElementById("kidsChallenge");
  if(!container)return;
  const today=periodKey("daily");
  let scores={};
  kidChores.forEach(kid=>{
    const card=document.createElement("article");card.className="kid-card "+kid.color;
    const heading=document.createElement("div");heading.className="kid-heading";
    const name=document.createElement("h3");name.textContent=kid.name;
    const age=document.createElement("span");age.textContent=kid.age;
    heading.append(name,age);card.appendChild(heading);
    const score=document.createElement("p");score.className="kid-score";
    const count=kid.chores.filter((_,i)=>!!state.kidChecks[today+"|"+kid.id+"|"+i]).length;
    scores[kid.id]=count;score.textContent="⭐".repeat(count)+"☆".repeat(kid.chores.length-count)+" "+count+"/"+kid.chores.length+" stars";card.appendChild(score);
    kid.chores.forEach((chore,i)=>{
      const label=document.createElement("label");label.className="kid-chore"+(state.kidChecks[today+"|"+kid.id+"|"+i]?" done":"");
      const input=document.createElement("input");input.type="checkbox";input.checked=!!state.kidChecks[today+"|"+kid.id+"|"+i];
      input.setAttribute("aria-label","Mark "+kid.name+"'s chore complete");
      const heart=document.createElement("span");heart.className="heart-mark";heart.setAttribute("aria-hidden","true");heart.textContent=input.checked?"♥":"♡";
      input.addEventListener("change",()=>{state.kidChecks[today+"|"+kid.id+"|"+i]=input.checked;save();render();});
      const text=document.createElement("span");text.textContent=chore;label.append(input,heart,text);card.appendChild(label);
    });
    container.appendChild(card);
  });
  const result=document.getElementById("captainResult");
  if(scores.layla===scores.nj)result.textContent=scores.layla===0?"Your first stars are waiting!":"It’s a tie! Layla and NJ are co-captains! 🏆";
  else result.textContent=(scores.layla>scores.nj?"Layla":"NJ")+" is leading the Cleanup Captain Challenge! Keep cheering each other on! 🌟";
}
function render(){
  const date=new Date();
  document.getElementById("todayLabel").textContent=date.toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric"});
  document.querySelectorAll(".tab").forEach(b=>b.classList.toggle("active",b.dataset.period===activePeriod));
  document.getElementById("periodTitle").textContent=periodNames[activePeriod];
  document.getElementById("periodNote").textContent=periodNotes[activePeriod];
  document.getElementById("periodEyebrow").textContent=activePeriod==="daily"?"A FRESH START":activePeriod==="weekly"?"YOUR WEEKLY RESET":"A LITTLE DEEP CLEAN";
  const all=state.tasks.filter(t=>t.period===activePeriod), done=all.filter(isDone).length;
  const list=document.getElementById("roomLists"); list.innerHTML="";
  const rooms=[...new Set(all.map(t=>t.room))];
  document.getElementById("emptyState").classList.toggle("hidden",all.length!==0);
  rooms.forEach(room=>{
    const group=document.createElement("div");group.className="room-group";
    const first=all.find(t=>t.room===room);
    const heading=document.createElement("div");heading.className="room-title";heading.textContent=first.icon+" "+room;group.appendChild(heading);
    all.filter(t=>t.room===room).forEach(task=>{
      const label=document.createElement("label");label.className="task-row"+(isDone(task)?" done":"");
      const input=document.createElement("input");input.type="checkbox";input.checked=isDone(task);input.setAttribute("aria-label","Mark "+task.name+" complete");
      input.addEventListener("change",()=>{state.checks[checkKey(task)]=input.checked;save();render();});
      const text=document.createElement("span");text.textContent=task.name;
      label.append(input,text);group.appendChild(label);
    });
    list.appendChild(group);
  });
  const total=state.tasks.filter(t=>t.period==="daily").length, finished=state.tasks.filter(t=>t.period==="daily"&&isDone(t)).length;
  document.getElementById("dailyCount").textContent=finished+"/"+total;
  for(const p of ["weekly","monthly"]){const n=state.tasks.filter(t=>t.period===p),d=n.filter(isDone).length;document.getElementById(p+"Count").textContent=d+"/"+n.length;}
  const pct=all.length?Math.round(done/all.length*100):0;
  document.getElementById("progressPercent").textContent=pct+"%";
  document.querySelector(".progress-ring").style.setProperty("--progress",pct+"%");
  document.getElementById("encouragement").textContent=pct===100&&all.length?"You did it! Look at that happy home! 🎉":pct>0?"You’ve checked off "+done+" little wins. Keep shining!":"Every checkmark is a little win.";
  renderKidsChallenge();
}
document.querySelectorAll(".tab").forEach(b=>b.addEventListener("click",()=>{activePeriod=b.dataset.period;render();}));
document.getElementById("addTaskForm").addEventListener("submit",e=>{
  e.preventDefault();const name=document.getElementById("taskName").value.trim();if(!name)return;
  const room=document.getElementById("taskRoom").value,period=document.getElementById("taskPeriod").value;
  const icons={"Kitchen":"🧁","Living Room":"🛋️","Bathroom":"🛁","Bedroom":"🧸","Kids’ Shared Bedroom":"🧸","Laundry Room":"🧺","Whole Home":"🏡"};
  state.tasks.push({id:"custom-"+Date.now(),room,icon:icons[room],period,name,custom:true});save();activePeriod=period;document.getElementById("taskName").value="";render();
});
document.getElementById("resetButton").addEventListener("click",()=>{
  if(!confirm("Clear the checkmarks for this "+activePeriod+" list? Your tasks will stay."))return;
  state.tasks.filter(t=>t.period===activePeriod).forEach(t=>state.checks[checkKey(t)]=false);save();render();
});
window.MyHappyHomeGetState=()=>state;
window.MyHappyHomeApplyCloudState=next=>{state={tasks:Array.isArray(next.tasks)?next.tasks:[],checks:next.checks||{},kidChecks:next.kidChecks||{}};localStorage.setItem(STORE_KEY,JSON.stringify(state));render();};
if("serviceWorker" in navigator){window.addEventListener("load",()=>navigator.serviceWorker.register("./service-worker.js").catch(()=>{}));}
render();

(() => {
  const config = window.MY_HAPPY_HOME_SUPABASE;
  const panel = document.getElementById("familyCloud");
  const status = document.getElementById("cloudStatus");
  const authPanel = document.getElementById("cloudAuth");
  const householdPanel = document.getElementById("cloudHousehold");
  const signedPanel = document.getElementById("cloudSignedIn");
  const client = config && window.supabase && config.publishableKey && config.publishableKey.startsWith("sb_publishable_")
    ? window.supabase.createClient(config.url, config.publishableKey)
    : null;
  let user = null, householdId = null, saving = false, saveAgain = false, realtime = null;

  function message(text, error=false) {
    status.textContent = text;
    status.classList.toggle("error", error);
  }
  function show(which) {
    authPanel.classList.toggle("hidden", which !== "auth");
    householdPanel.classList.toggle("hidden", which !== "household");
    signedPanel.classList.toggle("hidden", which !== "signed");
  }
  function localState() {
    return window.MyHappyHomeGetState ? window.MyHappyHomeGetState() : {tasks:[],checks:{},kidChecks:{}};
  }
  function applyState(next) {
    if (window.MyHappyHomeApplyCloudState) window.MyHappyHomeApplyCloudState(next);
  }
  function periodNow(period) {
    const d = new Date(), y=d.getFullYear(), m=String(d.getMonth()+1).padStart(2,"0"), day=String(d.getDate()).padStart(2,"0");
    if(period==="daily") return y+"-"+m+"-"+day;
    if(period==="monthly") return y+"-"+m;
    const date=new Date(y,d.getMonth(),d.getDate()), weekday=(date.getDay()+6)%7;
    date.setDate(date.getDate()-weekday);
    return date.getFullYear()+"-"+String(date.getMonth()+1).padStart(2,"0")+"-"+String(date.getDate()).padStart(2,"0");
  }
  async function showInviteCode(id) {
    const codeLine=document.getElementById("householdCode");
    codeLine.textContent="Retrieving your household invite code…";
    const result=await client.rpc("get_household_invite_code",{target_household:id});
    if(result.error) {
      codeLine.textContent="Your account is connected, but the invite code could not be retrieved yet.";
      console.warn("Invite code lookup:",result.error.message);
      return;
    }
    codeLine.textContent="Invite code: "+result.data;
    window.__MY_HAPPY_HOME_INVITE=result.data;
  }
  async function loadHousehold(id) {
    message("Loading your family's shared home…");
    const [tasks, checks, kids] = await Promise.all([
      client.from("home_tasks").select("id,room,icon,period,name,is_custom").eq("household_id",id),
      client.from("task_completions").select("task_id,period_key,completed").eq("household_id",id),
      client.from("kid_completions").select("period_key,child_id,chore_index,completed").eq("household_id",id)
    ]);
    for (const result of [tasks,checks,kids]) if(result.error) throw result.error;
    const next = {
      tasks: tasks.data.map(t=>({id:t.id,room:t.room,icon:t.icon,period:t.period,name:t.name,custom:t.is_custom})),
      checks: {},
      kidChecks: {}
    };
    checks.data.forEach(c=>{next.checks[c.task_id+"|"+c.period_key]=c.completed;});
    kids.data.forEach(c=>{next.kidChecks[c.period_key+"|"+c.child_id+"|"+c.chore_index]=c.completed;});
    householdId = id;
    applyState(next);
    show("signed");
    message("You're connected! Changes sync with your family. 💗");
    document.getElementById("householdCode").textContent = "Retrieving your household invite code…";
    subscribe();
  }
  async function syncState() {
    if (!client || !user || !householdId) return;
    if (saving) { saveAgain = true; return; }
    saving = true;
    try {
      const state = localState();
      if (state.tasks.length) {
        const rows = state.tasks.map(t=>({household_id:householdId,id:t.id,room:t.room,icon:t.icon||"🏡",period:t.period,name:t.name,is_custom:!!t.custom}));
        const r = await client.from("home_tasks").upsert(rows,{onConflict:"household_id,id"});
        if(r.error) throw r.error;
      }
      const completions = Object.entries(state.checks||{}).map(([key,completed])=>{
        const split=key.lastIndexOf("|");
        return {household_id:householdId,task_id:key.slice(0,split),period_key:key.slice(split+1),completed:!!completed,updated_by:user.id};
      }).filter(x=>x.task_id && x.period_key);
      if(completions.length) {
        const r=await client.from("task_completions").upsert(completions,{onConflict:"household_id,task_id,period_key"});
        if(r.error) throw r.error;
      }
      const kidRows=Object.entries(state.kidChecks||{}).map(([key,completed])=>{
        const [period_key,child_id,index]=key.split("|");
        return {household_id:householdId,period_key,child_id,chore_index:Number(index),completed:!!completed,updated_by:user.id};
      }).filter(x=>x.period_key && ["layla","nj"].includes(x.child_id) && Number.isInteger(x.chore_index));
      if(kidRows.length) {
        const r=await client.from("kid_completions").upsert(kidRows,{onConflict:"household_id,period_key,child_id,chore_index"});
        if(r.error) throw r.error;
      }
      message("All caught up — your family's progress is saved. ✨");
    } catch(e) {
      message("Sync paused: "+(e.message||"Please try again."),true);
    } finally {
      saving=false;
      if(saveAgain){saveAgain=false;syncState();}
    }
  }
  let saveTimer;
  function queueSave() {
    if(!householdId) return;
    clearTimeout(saveTimer);
    saveTimer=setTimeout(syncState,350);
  }
  function subscribe() {
    if(realtime) client.removeChannel(realtime);
    realtime=client.channel("my-happy-home-"+householdId)
      .on("postgres_changes",{event:"*",schema:"public",table:"home_tasks",filter:"household_id=eq."+householdId},()=>refreshRemote())
      .on("postgres_changes",{event:"*",schema:"public",table:"task_completions",filter:"household_id=eq."+householdId},payload=>{
        if(payload.new && payload.new.updated_by===user.id) return;
        refreshRemote();
      })
      .on("postgres_changes",{event:"*",schema:"public",table:"kid_completions",filter:"household_id=eq."+householdId},payload=>{
        if(payload.new && payload.new.updated_by===user.id) return;
        refreshRemote();
      }).subscribe();
  }
  let refreshTimer;
  function refreshRemote() {
    clearTimeout(refreshTimer);
    refreshTimer=setTimeout(()=>loadHousehold(householdId).catch(e=>message(e.message,true)),500);
  }
  async function checkSession(session) {
    user=session?.user||null;
    if(!user){householdId=null;show("auth");message("Sign in or create an account to share your home.");return;}
    document.getElementById("signedEmail").textContent=user.email||"Signed in";
    const memberships=await client.from("household_members").select("household_id,role").eq("user_id",user.id);
    if(memberships.error) throw memberships.error;
    if(memberships.data.length) {
      await loadHousehold(memberships.data[0].household_id);
      await showInviteCode(memberships.data[0].household_id);
    } else {
      show("household");
      message("You're signed in. Create your family home or join one with an invite code.");
    }
  }
  async function run(action) {
    try { await action(); }
    catch(e) { message(e.message||"Something went wrong. Please try again.",true); }
  }

  document.getElementById("signUpButton").addEventListener("click",()=>run(async()=>{
    const email=document.getElementById("authEmail").value.trim(), password=document.getElementById("authPassword").value;
    if(!email||password.length<6) throw new Error("Enter your email and a password with at least 6 characters.");
    const r=await client.auth.signUp({email,password});
    if(r.error) throw r.error;
    if(r.data.session) await checkSession(r.data.session);
    else message("Check your email for a confirmation link. Then come back here and sign in.");
  }));
  document.getElementById("signInButton").addEventListener("click",()=>run(async()=>{
    const email=document.getElementById("authEmail").value.trim(), password=document.getElementById("authPassword").value;
    const r=await client.auth.signInWithPassword({email,password});
    if(r.error) throw r.error;
    await checkSession(r.data.session);
  }));
  document.getElementById("createHouseholdButton").addEventListener("click",()=>run(async()=>{
    const r=await client.rpc("create_household",{household_name:"My Happy Home"});
    if(r.error) throw r.error;
    const created=Array.isArray(r.data)?r.data[0]:r.data;
    if(!created?.household_id) throw new Error("The household was created, but its details could not be read. Please sign out and back in.");
    window.__MY_HAPPY_HOME_INVITE=created.invite_code;
    householdId=created.household_id;
    await syncState();
    await loadHousehold(householdId);
    document.getElementById("householdCode").textContent="Invite code: "+created.invite_code;
    message("Your family home is ready! Share this invite code with your partner. 💗");
  }));
  document.getElementById("joinHouseholdButton").addEventListener("click",()=>run(async()=>{
    const code=document.getElementById("inviteCodeInput").value.trim();
    if(!code) throw new Error("Enter the invite code from the household owner.");
    const r=await client.rpc("join_household",{code});
    if(r.error) throw r.error;
    await loadHousehold(r.data);
    await showInviteCode(r.data);
  }));
  document.getElementById("copyInviteButton").addEventListener("click",()=>run(async()=>{
    const displayed=document.getElementById("householdCode").textContent||"";
    const code=displayed.replace(/^Invite code:\s*/,"").trim();
    if(!code || code==="Ask the household owner for the code") throw new Error("Your invite code is not showing yet. Please wait for the family home to finish loading.");
    try { await navigator.clipboard.writeText(code); }
    catch(e) {
      const field=document.createElement("textarea");field.value=code;field.style.position="fixed";field.style.opacity="0";
      document.body.appendChild(field);field.select();
      const copied=document.execCommand("copy");field.remove();
      if(!copied) throw new Error("Copy is unavailable on this browser. Press and hold the invite code to copy it.");
    }
    message("Invite code copied! Send it to your partner. 💗");
  }));
  document.getElementById("signOutButton").addEventListener("click",()=>run(async()=>{
    const r=await client.auth.signOut();if(r.error)throw r.error;
    householdId=null;show("auth");message("You've signed out.");
  }));

  if(!client) {
    show("auth");
    message("The Supabase connection settings need attention. Check supabase-config.js for the publishable key.",true);
    ["signUpButton","signInButton","createHouseholdButton","joinHouseholdButton"].forEach(id=>document.getElementById(id).disabled=true);
    return;
  }
  window.MyHappyHomeCloud={queueSave,refresh:()=>householdId&&loadHousehold(householdId)};
  client.auth.onAuthStateChange((_event,session)=>{setTimeout(()=>run(()=>checkSession(session)),0);});
  client.auth.getSession().then(({data,error})=>{if(error)message(error.message,true);else run(()=>checkSession(data.session));});
  document.addEventListener("visibilitychange",()=>{if(!document.hidden&&householdId)refreshRemote();});
  window.setInterval(()=>{if(householdId&&!document.hidden)refreshRemote();},15000);
})();
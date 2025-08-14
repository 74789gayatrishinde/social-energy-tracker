// ====== Storage ======
const KEY = "social_energy_v1";
const load = () => JSON.parse(localStorage.getItem(KEY) || "[]");
const save = (arr) => localStorage.setItem(KEY, JSON.stringify(arr));

// ====== DOM ======
const form = document.getElementById("entry-form");
const dt = document.getElementById("dt");
const duration = document.getElementById("duration");
const itype = document.getElementById("itype");
const people = document.getElementById("people");
const moodBefore = document.getElementById("moodBefore");
const moodAfter = document.getElementById("moodAfter");
const energy = document.getElementById("energy");
const notes = document.getElementById("notes");

const tbody = document.querySelector("#tbl tbody");
const sCount = document.getElementById("s-count");
const sAvg = document.getElementById("s-avg");
const sTopPerson = document.getElementById("s-top-person");
const insightBox = document.getElementById("insight");

const q = document.getElementById("q");
const fType = document.getElementById("f-type");
const fMood = document.getElementById("f-mood");
const fMonth = document.getElementById("f-month");
const clearFilters = document.getElementById("clear-filters");

const btnClearAll = document.getElementById("clear-all");
const btnExportCsv = document.getElementById("export-csv");
const btnExportJson = document.getElementById("export-json");
const btnImportJson = document.getElementById("import-json");
const fileInput = document.getElementById("file-input");

let personChart, typeChart, timeChart;
dt.valueAsDate = new Date();

// ====== Helpers ======
const id = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));
const fmtDate = (d) => new Date(d).toLocaleString(undefined,{year:"numeric",month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"});
const avg = (arr, key) => arr.length ? arr.reduce((s,x)=>s+(+x[key]),0)/arr.length : 0;
const group = (arr, by, val) => arr.reduce((m,x)=>((m[x[by]??"Unknown"]=(m[x[by]??"Unknown"]||[])).push(x),m),{});
const groupPeople = (arr) => {
  const map = {};
  arr.forEach(x=>{
    (x.people||[]).forEach(p=>{
      (map[p]=map[p]||[]).push(x);
    });
  });
  return map;
}

// ====== Filters ======
function applyFilters(data){
  return data.filter(x=>{
    const text = (q.value||"").toLowerCase();
    const matchesText = !text || (x.people.join(", ").toLowerCase().includes(text) || (x.notes||"").toLowerCase().includes(text));
    const matchesType = !fType.value || x.itype === fType.value;
    const matchesMood = !fMood.value || x.moodAfter === fMood.value;
    const month = fMonth.value;
    const matchesMonth = !month || new Date(x.dt).toISOString().slice(0,7)===month;
    return matchesText && matchesType && matchesMood && matchesMonth;
  });
}

// ====== Render ======
function render(){
  const data = applyFilters(load());
  // table
  tbody.innerHTML = "";
  data.sort((a,b)=>new Date(b.dt)-new Date(a.dt)).forEach(x=>{
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>${fmtDate(x.dt)}</td>
      <td><span class="badge">${x.itype}</span></td>
      <td>${x.people.join(", ")||"-"}</td>
      <td>${x.duration}m</td>
      <td>${x.moodBefore} → ${x.moodAfter}</td>
      <td>${x.energy}</td>
      <td>${x.notes||"-"}</td>
      <td><button class="ghost delete" data-id="${x.id}">Delete</button></td>
    `;
    tbody.appendChild(tr);
  });
  tbody.querySelectorAll(".delete").forEach(btn=>{
    btn.addEventListener("click",()=>{
      const arr = load().filter(x=>x.id!==btn.dataset.id);
      save(arr); render();
    });
  });

  // stats
  sCount.textContent = data.length;
  sAvg.textContent = data.length? avg(data,"energy").toFixed(1): "–";

  // top person by avg energy
  const per = groupPeople(data);
  const personAvg = Object.entries(per).map(([p,rows])=>[p, avg(rows,"energy")]).sort((a,b)=>b[1]-a[1])[0];
  sTopPerson.textContent = personAvg? `${personAvg[0]} · ${personAvg[1].toFixed(1)}`:"–";

  // insights
  if(data.length<3){ insightBox.textContent="Add a few entries to unlock insights."; }
  else{
    const byType = group(data,"itype");
    const bestType = Object.entries(byType).map(([t,rows])=>[t,avg(rows,"energy")]).sort((a,b)=>b[1]-a[1])[0];
    // delta mood: after vs before (numerical mapping)
    const moodScore = m=>({Happy:3,Calm:2,Neutral:1,Anxious:-1,Stressed:-2,Sad:-3,"Low-Energy":-2}[m]||0);
    const delta = avg(data.map(x=>({energy: moodScore(x.moodAfter)-moodScore(x.moodBefore)})),"energy");
    const dow = {}; data.forEach(x=>{const d=new Date(x.dt).getDay(); dow[d]=(dow[d]||[]); dow[d].push(x.energy);});
    const peakDow = Object.entries(dow).map(([d,vals])=>[+d, vals.reduce((a,b)=>a+b,0)/vals.length]).sort((a,b)=>b[1]-a[1])[0];
    const dowName = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"][peakDow?.[0]??0];

    insightBox.innerHTML =
      `Best interaction type: <b>${bestType?.[0]||"–"}</b> (avg ${bestType?bestType[1].toFixed(1):"–"}). 
       Mood shift (after - before): <b>${delta>=0?"+":""}${delta.toFixed(2)}</b>. 
       Highest average energy day: <b>${dowName}</b>.`;
  }

  renderCharts(data);
}

function renderCharts(data){
  [personChart,typeChart,timeChart].forEach(c=>c&&c.destroy());

  // Avg energy by person (top 10)
  const per = groupPeople(data);
  const personPairs = Object.entries(per).map(([p,rows])=>[p, avg(rows,"energy")]).sort((a,b)=>b[1]-a[1]).slice(0,10);
  const pctx = document.getElementById("personChart");
  personChart = new Chart(pctx, {
    type:"bar",
    data:{ labels: personPairs.map(x=>x[0]), datasets:[{ label:"Avg Energy", data: personPairs.map(x=>x[1]) }] },
    options:{ plugins:{ legend:{display:false}}, scales:{ y:{ beginAtZero:true, max:10 } } }
  });

  // Avg energy by type
  const byType = group(data,"itype");
  const tlabels = Object.keys(byType);
  const tvalues = tlabels.map(k=>avg(byType[k],"energy"));
  const tctx = document.getElementById("typeChart");
  typeChart = new Chart(tctx, {
    type:"doughnut",
    data:{ labels:tlabels, datasets:[{ data:tvalues }] },
    options:{}
  });

  // Energy over time (date-wise average)
  const byDate = {};
  data.forEach(x=>{
    const d = new Date(x.dt).toISOString().slice(0,10);
    (byDate[d]=byDate[d]||[]).push(x.energy);
  });
  const dates = Object.keys(byDate).sort();
  const vals = dates.map(d=>byDate[d].reduce((a,b)=>a+b,0)/byDate[d].length);
  const timeCtx = document.getElementById("timeChart");
  timeChart = new Chart(timeCtx, {
    type:"line",
    data:{ labels:dates, datasets:[{ label:"Avg Energy", data:vals, tension:0.25 }] },
    options:{ plugins:{ legend:{display:false}}, scales:{ y:{ beginAtZero:true, max:10 } } }
  });
}

// ====== Events ======
form.addEventListener("submit",(e)=>{
  e.preventDefault();
  const rec = {
    id: id(),
    dt: dt.value,
    duration: +duration.value,
    itype: itype.value,
    people: (people.value||"").split(",").map(s=>s.trim()).filter(Boolean),
    moodBefore: moodBefore.value,
    moodAfter: moodAfter.value,
    energy: +energy.value,
    notes: notes.value.trim()
  };
  const arr = load(); arr.push(rec); save(arr);
  form.reset(); dt.valueAsDate = new Date();
  render();
});

btnClearAll.addEventListener("click",()=>{
  if(confirm("Clear all entries?")){ localStorage.removeItem(KEY); render(); }
});

[q,fType,fMood,fMonth].forEach(el=>el.addEventListener("input",render));
clearFilters.addEventListener("click",()=>{ q.value=""; fType.value=""; fMood.value=""; fMonth.value=""; render(); });

btnExportCsv.addEventListener("click",()=>{
  const rows = load();
  const head = ["id","dt","duration","itype","people","moodBefore","moodAfter","energy","notes"];
  const csv = [head.join(","), ...rows.map(r=>head.map(h=>JSON.stringify(String(h==="people"?r[h].join(";"):r[h]??""))).join(","))].join("\n");
  download("social-energy.csv","text/csv",csv);
});
btnExportJson.addEventListener("click",()=>{
  download("social-energy.json","application/json", JSON.stringify(load(),null,2));
});
btnImportJson.addEventListener("click",()=>fileInput.click());
fileInput.addEventListener("change", async ()=>{
  const f = fileInput.files[0]; if(!f) return;
  try{
    const text = await f.text();
    const data = JSON.parse(text);
    if(!Array.isArray(data)) throw new Error("Invalid format");
    save(data); render(); alert("Import successful!");
  }catch(err){ alert("Import failed: "+err.message); }
  fileInput.value="";
});

function download(name,type,text){
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([text],{type}));
  a.download = name; a.click(); URL.revokeObjectURL(a.href);
}

// ====== Init ======
render();

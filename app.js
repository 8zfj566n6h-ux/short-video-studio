(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const key = "short-video-topic-studio-v1";
  const states = ["待筛选","已入选","制作中","待发布","已发布","暂缓"];
  const criteria = ["受众痛点","定位匹配","需求证据","制作可行性","差异化"];
  const weights = [30,25,20,15,10];
  const initialProfile = {niche:"短视频运营知识与实操",audience:"个人创作者与小团队",platform:"抖音 / 小红书",goal:"建立专业认知，获得有效咨询",resources:"手机拍摄、口播、录屏；具体定位待补充"};
  const extraFields = ["structure","material","spreadCheck","factCheck","shoot","window","views","retention2","retention5","watch","completion","engagement","nextAction"];
  let data = {version:1,profile:initialProfile,references:[],topics:starter.map(t=>({...t,ratings:[...t.ratings]}))};
  let editable = null;
  let storageOK = true;
  let timer;
  function notice(message) {
    $("notice").textContent = message;
    $("notice").style.display = "block";
    clearTimeout(timer);
    timer = setTimeout(()=>$("notice").style.display="none",3500);
  }
  function score(t) {
    return Math.round(t.ratings.reduce((sum,n,i)=>sum+n*weights[i]/5,0));
  }
  function validData(d) {
    if (!d || d.version !== 1 || !Array.isArray(d.topics) || !d.profile || typeof d.profile !== "object") return false;
    const ids = new Set();
    return d.topics.every(t=>{
      if (!t || typeof t.id !== "string" || !t.id || ids.has(t.id) || typeof t.title !== "string" || !t.title.trim() || typeof t.pillar !== "string" || !states.includes(t.status) || !Array.isArray(t.ratings) || t.ratings.length !== 5 || !t.ratings.every(n=>Number.isInteger(n)&&n>=1&&n<=5)) return false;
      ids.add(t.id);
      return ["audience","platform","hook","outline","cta","source","date","review","reason","refId",...extraFields].every(k=>t[k]===undefined||typeof t[k]==="string");
    }) && Object.keys(initialProfile).every(k=>d.profile[k]===undefined||typeof d.profile[k]==="string")
      && (d.references===undefined || (Array.isArray(d.references) && d.references.every(r=>r && typeof r.id==="string" && typeof r.title==="string" && Object.values(r).every(v=>typeof v==="string")) && new Set(d.references.map(r=>r.id)).size===d.references.length))
      && (d.platformAccounts===undefined || (Array.isArray(d.platformAccounts) && d.platformAccounts.length<=30 &&
        d.platformAccounts.every(a=>a && ["抖音","小红书","视频号"].includes(a.platform) &&
          ["id","name","url","position","notes","collection","collectedAt","query"].every(k=>a[k]===undefined||typeof a[k]==="string")) &&
        new Set(d.platformAccounts.map(a=>a.id||"legacy-"+a.platform)).size===d.platformAccounts.length))
      && (d.activePlatform===undefined || ["","抖音","小红书","视频号"].includes(d.activePlatform))
      && (d.activeAccountId===undefined || typeof d.activeAccountId==="string");
  }
  const remote=window.StudioRemote;
  try {
    const saved = remote?null:localStorage.getItem(key);
    if(remote&&remote.data!==null){
      if(validData(remote.data))data=remote.data;
      else {remote.block();storageOK=false;}
    }
    if (saved) {
      const parsed = JSON.parse(saved);
      if (validData(parsed)) data = parsed;
      else notice("已保存的数据格式异常，请从备份恢复。");
    }
  } catch (e) { storageOK = false; }
  function save() {
    try { if(remote)remote.save(data);else localStorage.setItem(key,JSON.stringify(data)); storageOK=true; }
    catch(e) { storageOK=false; notice("浏览器无法保存，请立即导出备份。"); }
    render();
  }
  function el(tag,cls,txt) {
    const n=document.createElement(tag);
    if(cls) n.className=cls;
    if(txt!==undefined) n.textContent=txt;
    return n;
  }
  function option(value,label) {
    const o=el("option","",label===undefined?value:label); o.value=value; return o;
  }
  function localDate(d) {
    return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
  }
  function render() {
    $("position").textContent = (data.profile.niche||"未设领域")+" · "+(data.profile.audience||"未设人群")+" · "+(data.profile.platform||"未设平台");
    const monday = new Date(); monday.setDate(monday.getDate()-((monday.getDay()+6)%7));
    const sunday = new Date(monday); sunday.setDate(sunday.getDate()+6);
    const start=localDate(monday),end=localDate(sunday);
    const stats=[
      [data.topics.length,"全部选题"],
      [data.topics.filter(t=>["已入选","制作中","待发布"].includes(t.status)).length,"推进中"],
      [data.topics.filter(t=>t.date&&t.date>=start&&t.date<=end&&t.status!=="暂缓").length,"本周排期"],
      [data.topics.filter(t=>t.status==="已发布").length,"已发布"]
    ];
    $("stats").replaceChildren(...stats.map(([n,label])=>{
      const box=el("div","stat"); box.append(el("b","",n),el("span","",label)); return box;
    }));
    const oldP=$("pillar").value, oldS=$("status").value;
    const pillars=[...new Set(data.topics.map(t=>t.pillar))].sort();
    $("pillar").replaceChildren(option("","全部栏目"),...pillars.map(p=>option(p)));
    if(pillars.includes(oldP)) $("pillar").value=oldP;
    $("pillars").replaceChildren(...pillars.map(p=>option(p)));
    $("status").replaceChildren(option("","全部状态"),...states.map(s=>option(s)));
    if(states.includes(oldS)) $("status").value=oldS;
    renderCards();
    document.querySelector(".foot").textContent=remote?"数据同步至服务器 · 请关注同步状态并定期导出备份":storageOK?"数据保存在当前浏览器 · 示例选题需要结合实际账号验证 · 定期导出备份":"本地存储不可用 · 请导出备份以保留修改";
    document.dispatchEvent(new Event("studio:render"));
  }
  function renderCards() {
    const q=$("search").value.trim().toLowerCase(),p=$("pillar").value,s=$("status").value;
    const list=data.topics.filter(t=>(!p||t.pillar===p)&&(!s||t.status===s)&&(!q||[t.title,t.audience,t.pillar,t.hook,t.source].join(" ").toLowerCase().includes(q)));
    if($("sort").value==="score") list.sort((a,b)=>score(b)-score(a));
    if($("sort").value==="date") list.sort((a,b)=>(a.date||"9999").localeCompare(b.date||"9999"));
    if($("sort").value==="new") list.reverse();
    $("count").textContent="显示 "+list.length+" / "+data.topics.length+" 条";
    const cards=list.map(t=>{
      const card=el("article","topic-row"),body=el("div","row-body");
      body.append(el("h3","",t.title),el("p","",t.pillar+" · "+(t.audience||"目标人群待补充")));
      if(t.hook) body.append(el("p","row-hook",t.hook));
      const points=el("span","row-score",score(t)+" 分");
      const btn=el("button","","查看 / 编辑"); btn.type="button"; btn.addEventListener("click",()=>openEditor(t.id));
      card.append(body,el("span","tag",t.status),points,btn); return card;
    });
    $("cards").replaceChildren(...(cards.length?cards:[el("div","empty","没有符合条件的选题。调整筛选条件或新建选题。")]));
  }
  const form=$("editform");
  form.elements.status.replaceChildren(...states.map(s=>option(s)));
  $("ratings").replaceChildren(...criteria.map((c,i)=>{
    const label=el("label","",c+" "+weights[i]+"%"),sel=el("select"); sel.name="rating"+i;
    for(let n=1;n<=5;n++) sel.append(option(String(n)));
    label.append(sel); return label;
  }));
  const fields=["title","pillar","status","audience","platform","hook","outline","cta","source","date","review","reason",...extraFields];
  function openEditor(id,draft) {
    editable=id;
    pendingDraft=draft||{};
    const t=data.topics.find(x=>x.id===id)||{pillar:"",status:"待筛选",platform:data.activePlatform||data.profile.platform||"",ratings:[3,3,2,3,3],...draft};
    form.reset();
    fields.forEach(k=>{form.elements[k].value=t[k]||"";});
    t.ratings.forEach((v,i)=>{form.elements["rating"+i].value=String(v);});
    $("edithead").textContent=id?"编辑选题":"新建选题";
    $("remove").hidden=!id;
    $("editor").showModal();
  }
  form.addEventListener("submit",e=>{
    e.preventDefault();
    const t={...data.topics.find(x=>x.id===editable),...(!editable?pendingDraft:{}),id:editable||("topic-"+Date.now()+"-"+Math.random().toString(36).slice(2,9)),ratings:criteria.map((_,i)=>Number(form.elements["rating"+i].value))};
    fields.forEach(k=>{t[k]=form.elements[k].value.trim();});
    if(!t.title||!t.pillar) {notice("请填写标题和栏目。");return;}
    const index=data.topics.findIndex(x=>x.id===editable);
    if(index>=0) data.topics[index]=t; else data.topics.push(t);
    $("editor").close(); save(); notice("选题已保存");
  });
  $("remove").addEventListener("click",()=>{
    if(!editable||!confirm("确定删除这条选题？")) return;
    data.topics=data.topics.filter(t=>t.id!==editable); $("editor").close(); save(); notice("选题已删除");
  });
  $("add").addEventListener("click",()=>openEditor(null));
  $("libraryadd").addEventListener("click",()=>openEditor(null));
  document.querySelectorAll("[data-close]").forEach(b=>b.addEventListener("click",()=>$(b.dataset.close).close()));
  ["pillar","status","sort"].forEach(id=>$(id).addEventListener("change",renderCards));
  $("search").addEventListener("input",renderCards);
  $("settings").addEventListener("click",()=>{
    const f=$("profileform");
    Object.keys(initialProfile).forEach(k=>{f.elements[k].value=data.profile[k]||"";});
    $("profile").showModal();
  });
  $("profileform").addEventListener("submit",e=>{
    e.preventDefault();
    const f=e.currentTarget;
    Object.keys(initialProfile).forEach(k=>{data.profile[k]=f.elements[k].value.trim();});
    $("profile").close(); save(); notice("账号设置已保存");
  });
  function download(name,content,type) {
    const url=URL.createObjectURL(new Blob([content],{type}));
    const a=el("a"); a.href=url; a.download=name; document.body.append(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  function makeOutline(structure,material) {
    const parts={
      "问题解决型":["展示具体痛点","解释原因","演示解决方法","展示结果或验证方式"],
      "经验分享型":["交代真实经历的场景","讲述过程与关键动作","说明实际收获","给出适用建议"],
      "案例解析型":["交代案例背景","展示关键动作","解释可借鉴的点","说明适用条件"],
      "认知提升型":["呈现原有认知","提出新视角并解释","给出可执行建议","用画面总结"]
    }[structure];
    if(!parts)return "";
    return "素材依据："+(material||"待补充")+"\n\n"+
      ["0–3 秒","3–12 秒","12–35 秒","35–50 秒"].map((time,i)=>
        time+" · "+parts[i]+"\n口播：[填写自己的表达]\n画面：[填写镜头与字幕]"
      ).join("\n\n");
  }
  $("scriptoutline").addEventListener("click",()=>{
    const f=form.elements;
    if(!f.structure.value||!f.material.value.trim()){notice("请先选择结构并填写真实素材。");return;}
    if(f.outline.value.trim()&&!confirm("用新提纲替换当前内容结构？"))return;
    f.outline.value=makeOutline(f.structure.value,f.material.value.trim());
    notice("分段提纲已生成，请补充口播和画面。");
  });
  $("scriptdownload").addEventListener("click",()=>{
    const f=form.elements;
    const sections=[["选题",f.title.value],["结构",f.structure.value],["真实素材",f.material.value],
      ["开头",f.hook.value],["分段口播",f.outline.value],["拍摄清单",f.shoot.value],
      ["行动引导",f.cta.value],["传播审核",f.spreadCheck.value],["事实审核",f.factCheck.value],["来源",f.source.value]];
    download("脚本草稿.md","# "+(f.title.value||"未命名脚本")+"\n\n"+sections.slice(1).map(([k,v])=>"## "+k+"\n\n"+(v||"待补充")).join("\n\n"),"text/markdown;charset=utf-8");
  });
  $("export").addEventListener("click",()=>download("选题库-"+localDate(new Date())+".json",JSON.stringify(data,null,2),"application/json;charset=utf-8"));
  $("csv").addEventListener("click",()=>{
    const headers=["标题","栏目","状态","人群","平台","开头","内容结构","引导","来源","排期","评分",...criteria,"复盘","筛选理由",...extraFields];
    function cell(v) {
      let s=String(v??"");
      if(s.trimStart() && "=+@-".includes(s.trimStart().charAt(0))) s="'"+s;
      return '"'+s.replace(/"/g,'""')+'"';
    }
    const rows=data.topics.map(t=>[t.title,t.pillar,t.status,t.audience,t.platform,t.hook,t.outline,t.cta,t.source,t.date,score(t),...t.ratings,t.review,t.reason,...extraFields.map(k=>t[k])]);
    download("选题库-"+localDate(new Date())+".csv","\ufeff"+[headers,...rows].map(r=>r.map(cell).join(",")).join("\r\n"),"text/csv;charset=utf-8");
  });
  $("import").addEventListener("click",()=>$("file").click());
  $("file").addEventListener("change",async e=>{
    const file=e.target.files[0]; e.target.value="";
    if(!file) return;
    try {
      const incoming=JSON.parse(await file.text());
      if(!validData(incoming)) throw new Error("format");
      if(!confirm("导入将替换当前选题和账号设置，是否继续？")) return;
      data=incoming; save(); notice("备份已导入");
    } catch(err) { notice("无法导入：请选择本工作台导出的有效 JSON 备份。"); }
  });
  let pendingDraft = {};
  window.TopicStudio = {
    getData:()=>data, save, notice,
    draft: d=>openEditor(null,d),
    edit: id=>openEditor(id),
    outline: makeOutline
  };
  render();
})();

(() => {
  "use strict";
  const studio=window.TopicStudio,$=id=>document.getElementById(id);
  const pages=["overview","account","weekly","benchmark","library","scripts","review"];
  let view="weekly",offset=0,pickDay="",allWeeks=false;
  let activePlatform=studio.getData().activePlatform||"",platform=activePlatform,editingPlatform="";
  const platforms=["抖音","小红书","视频号"];
  const node=(tag,cls,txt)=>{
    const n=document.createElement(tag);
    if(cls)n.className=cls;
    if(txt!==undefined)n.textContent=txt;
    return n;
  };
  const dateKey=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
  function days(){
    const monday=new Date();
    monday.setHours(12,0,0,0);
    monday.setDate(monday.getDate()-((monday.getDay()+6)%7)+offset*7);
    return Array.from({length:7},(_,i)=>{
      const d=new Date(monday);d.setDate(d.getDate()+i);return d;
    });
  }
  function switchView(next){
    if(!pages.includes(next))next="weekly";
    view=next;
    document.querySelectorAll("[data-page]").forEach(n=>n.hidden=n.dataset.page!==view);
    document.querySelectorAll("[data-view]").forEach(n=>{
      n.classList.toggle("active",n.dataset.view===view);
      if(n.dataset.view===view)n.setAttribute("aria-current","page");else n.removeAttribute("aria-current");
    });
    if(location.hash!=="#"+view)history.replaceState(null,"","#"+view);
    render();
  }
  document.querySelectorAll("[data-view]").forEach(n=>n.addEventListener("click",()=>switchView(n.dataset.view)));
  document.querySelectorAll("[data-backup]").forEach(n=>n.addEventListener("click",()=>$(n.dataset.backup).click()));
  window.addEventListener("hashchange",()=>switchView(location.hash.slice(1)));
  function edit(id,detail){
    studio.edit(id);
    if(detail!==undefined){
      const d=$("editform").querySelectorAll("details")[detail];
      if(d)d.open=true;
    }
  }
  function draft(day){
    studio.draft({date:day,status:"已入选",pillar:"待分类",ratings:[3,3,2,3,3]});
  }
  function openPicker(day){
    pickDay=day||dateKey(days()[0]);
    $("pickdate").value=pickDay;
    $("pickdate").min=dateKey(days()[0]);$("pickdate").max=dateKey(days()[6]);
    renderPicker();$("picker").showModal();
  }
  function renderPicker(){
    const list=studio.getData().topics.filter(t=>!["已发布","暂缓"].includes(t.status)&&(!platform||(t.platform||"").includes(platform)));
    const host=$("picklist");
    if(!list.length){host.replaceChildren(node("p","hint","暂无可排期选题"));return;}
    host.replaceChildren(...list.map(t=>{
      const b=node("button","",t.title+(t.date?" · "+t.date:""));
      b.addEventListener("click",()=>{
        const day=$("pickdate").value;
        if(!day||day<$("pickdate").min||day>$("pickdate").max){studio.notice("请选择本周日期");return;}
        if(t.date&&t.date!==day&&!confirm("将这条选题改到所选日期？"))return;
        t.date=day;if(t.status==="待筛选")t.status="已入选";
        $("picker").close();studio.save();studio.notice("已加入周计划");
      });return b;
    }));
  }
  function renderWeek(){
    const ds=days(),keys=ds.map(dateKey),topics=studio.getData().topics.filter(t=>!platform||(t.platform||"").includes(platform));
    const names=["周一","周二","周三","周四","周五","周六","周日"];
    const inWeek=topics.filter(t=>(allWeeks?!!t.date:keys.includes(t.date))&&t.status!=="暂缓");
    const activeDays=new Set(inWeek.map(t=>t.date)).size;
    const elsewhere=topics.filter(t=>t.date&&!keys.includes(t.date)&&t.status!=="暂缓").length;
    $("otherweeks").hidden=allWeeks||!elsewhere;
    $("otherweeks").replaceChildren(document.createTextNode("另有 "+elsewhere+" 条选题排期在其他周。 "));
    if(elsewhere){
      const link=node("button","","查看全部排期");
      link.addEventListener("click",()=>{allWeeks=true;renderWeek();});$("otherweeks").append(link);
    }
    $("weeklabel").textContent=(allWeeks?"全部已排期":keys[0]+" 至 "+keys[6])+"　"+inWeek.length+" 条 · 已排 "+activeDays+(allWeeks?" 天":"/7 天");
    $("weekgrid").hidden=allWeeks;
    $("weekheading").textContent=allWeeks?"全部计划":"周计划";
    $("allweeks").textContent=allWeeks?"返回本周":"全部排期";
    $("weekgrid").replaceChildren(...ds.map((d,i)=>{
      const day=node("div","day"+(keys[i]===dateKey(new Date())?" today":""));
      day.append(node("strong","",names[i]),node("small","",keys[i].slice(5)));
      const items=topics.filter(t=>t.date===keys[i]&&t.status!=="暂缓");
      if(!items.length)day.append(node("small","","空"));
      items.forEach(t=>{
        const b=node("button","day-topic",t.title);
        b.addEventListener("click",()=>edit(t.id));day.append(b);
      });
      const actions=node("div","day-actions");
      const add=node("button","","＋ 新建"),pick=node("button","","从库选");
      add.addEventListener("click",()=>draft(keys[i]));
      pick.addEventListener("click",()=>openPicker(keys[i]));
      actions.append(add,pick);day.append(actions);return day;
    }));
    const q=$("weeksearch").value.trim().toLowerCase(),s=$("weekstatus").value;
    const pills=$("statuspills");
    pills.replaceChildren(...["","待筛选","已入选","制作中","待发布","已发布"].map(state=>{
      const count=state?inWeek.filter(t=>t.status===state).length:inWeek.length;
      const b=node("button",s===state?"selected":"",(state||"全部")+" "+count);
      b.addEventListener("click",()=>{$("weekstatus").value=state;renderWeek();});return b;
    }));
    const list=topics.filter(t=>(allWeeks?!!t.date:keys.includes(t.date))&&t.status!=="暂缓"&&(!s||t.status===s)&&
      (!q||[t.title,t.audience,t.pillar,t.hook].join(" ").toLowerCase().includes(q))).sort((a,b)=>a.date.localeCompare(b.date));
    $("weekcount").textContent=list.length+" 条";
    $("weeklist").replaceChildren(...(list.length?list.map(t=>planRow(t)): [node("div","empty","暂无匹配选题，点击新建或从库选题。")]));
  }
  function planRow(t){
    const row=node("article","topic-row"),body=node("div","row-body");
    body.append(node("h3","",t.title),node("p","",t.date+" · "+t.pillar+" · "+(t.platform||"平台待定")));
    const b=node("button","","编辑");b.addEventListener("click",()=>edit(t.id));
    row.append(body,node("span","tag",t.status),b);return row;
  }
  function topicCard(t,action,label){
    const card=node("article","card");
    card.append(node("span","tag",t.status),node("h3","",t.title),node("p","",t.pillar+(t.date?" · "+t.date:"")));
    if(t.hook)card.append(node("p","hook",t.hook));
    const b=node("button","",label||"查看 / 编辑");b.addEventListener("click",action);card.append(b);return card;
  }
  function renderAccount(){
    const p=studio.getData().profile,dl=node("dl");
    [["领域",p.niche],["目标人群",p.audience],["主要平台",p.platform],["运营目标",p.goal],["资源与风格",p.resources]].forEach(([k,v])=>{
      dl.append(node("dt","",k),node("dd","",v||"待补充"));
    });
    $("accountinfo").replaceChildren(dl);
    const data=studio.getData(),host=$("platformaccounts");
    host.replaceChildren(...platforms.map(p=>{
      const account=(data.platformAccounts||[]).find(a=>a.platform===p)||{};
      const card=node("article","card platform-account");
      card.append(node("span","tag",data.activePlatform===p?"当前运营":"平台档案"),
        node("h3","",p+" · "+(account.name||"名称待填写")),
        node("p","",account.position||"账号定位待补充"));
      let url;
      try{const u=new URL(account.url);if(u.protocol==="https:"&&!u.username&&!u.password)url=u.href;}catch(e){}
      if(url){
        const link=node("a","","打开账号主页");link.href=url;link.target="_blank";link.rel="noopener noreferrer";card.append(link);
      }else card.append(node("p","","主页链接待填写"));
      if(account.notes)card.append(node("p","",account.notes));
      const actions=node("div","actions");
      const edit=node("button","","编辑档案");
      edit.addEventListener("click",()=>openPlatform(p));
      const select=node("button","",data.activePlatform===p?"当前账号":"设为当前");
      select.disabled=data.activePlatform===p;
      select.addEventListener("click",()=>{data.activePlatform=p;studio.save();studio.notice("已切换至"+p);});
      actions.append(edit,select);card.append(actions);return card;
    }));
  }
  function openPlatform(p){
    editingPlatform=p;
    const f=$("platformform"),a=(studio.getData().platformAccounts||[]).find(x=>x.platform===p)||{};
    f.reset();
    ["name","url","position","notes"].forEach(k=>{f.elements[k].value=a[k]||"";});
    $("platformhead").textContent="编辑"+p+"账号";
    $("platformdialog").showModal();
  }
  $("platformform").addEventListener("submit",e=>{
    e.preventDefault();
    const f=e.currentTarget.elements,data=studio.getData(),a={platform:editingPlatform};
    ["name","url","position","notes"].forEach(k=>{a[k]=f[k].value.trim();});
    if(a.url){
      try{const u=new URL(a.url);if(u.protocol!=="https:"||u.username||u.password)throw new Error();}
      catch(e){studio.notice("请填写有效的 HTTPS 主页链接。");return;}
    }
    data.platformAccounts=[...(data.platformAccounts||[]).filter(x=>x.platform!==editingPlatform),a];
    $("platformdialog").close();studio.save();studio.notice("账号档案已保存");
  });
  function syncActive(){
    const next=studio.getData().activePlatform||"";
    if(next===activePlatform)return;
    activePlatform=next;platform=next;
    document.querySelectorAll("[data-platform]").forEach(b=>b.classList.toggle("selected",b.dataset.platform===platform));
  }
  function render(){
    syncActive();
    if(view==="weekly")renderWeek();
    if(view==="account")renderAccount();
    if(view==="scripts"||view==="review"){
      const review=view==="review",list=studio.getData().topics.filter(t=>review?t.status==="已发布":t.status!=="暂缓");
      $(review?"reviewlist":"scriptlist").replaceChildren(...(list.length?list.map(t=>topicCard(t,()=>edit(t.id,review?1:0),review?"填写复盘":"编辑脚本")):[node("div","empty",review?"发布选题后可记录复盘。":"暂无可制作的选题。")]));
    }
  }
  $("prevweek").addEventListener("click",()=>{allWeeks=false;offset--;renderWeek();});
  $("thisweek").addEventListener("click",()=>{allWeeks=false;offset=0;renderWeek();});
  $("nextweek").addEventListener("click",()=>{allWeeks=false;offset++;renderWeek();});
  $("allweeks").addEventListener("click",()=>{allWeeks=!allWeeks;if(!allWeeks)offset=0;renderWeek();});
  $("weekadd").addEventListener("click",()=>draft(offset===0?dateKey(new Date()):dateKey(days()[0])));
  $("picktopic").addEventListener("click",()=>openPicker());
  $("weeksearch").addEventListener("input",renderWeek);
  $("weekstatus").addEventListener("change",renderWeek);
  $("quicksettings").addEventListener("click",()=>$("settings").click());
  document.querySelectorAll("[data-platform]").forEach(b=>b.addEventListener("click",()=>{
    platform=b.dataset.platform;
    document.querySelectorAll("[data-platform]").forEach(x=>x.classList.toggle("selected",x===b));
    renderWeek();
  }));
  document.querySelectorAll("[data-platform]").forEach(b=>b.classList.toggle("selected",b.dataset.platform===platform));
  $("todaylabel").textContent=new Intl.DateTimeFormat("zh-CN",{year:"numeric",month:"long",day:"numeric",weekday:"short"}).format(new Date());
  document.addEventListener("studio:render",render);
  switchView(location.hash.slice(1)||"weekly");
})();

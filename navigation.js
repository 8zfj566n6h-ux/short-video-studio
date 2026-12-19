(() => {
  "use strict";
  const studio=window.TopicStudio,$=id=>document.getElementById(id);
  const pages=["overview","account","browser","weekly","benchmark","library","scripts","review"];
  let view="weekly",offset=0,pickDay="",allWeeks=false;
  let activePlatform=studio.getData().activePlatform||"",platform=activePlatform,editingId="",collectId="";
  const platforms=["抖音","小红书","视频号"];
  const accountId=a=>a.id||"legacy-"+a.platform;
  const accounts=()=>studio.getData().platformAccounts||[];
  const findAccount=id=>accounts().find(a=>accountId(a)===id);
  const node=(tag,cls,txt)=>{
    const n=document.createElement(tag);
    if(cls)n.className=cls;
    if(txt!==undefined)n.textContent=txt;
    return n;
  };
  const officialLogin={"抖音":"https://creator.douyin.com/","小红书":"https://creator.xiaohongshu.com/"};
  function loginLink(p){
    if(!officialLogin[p])return null;
    const a=node("a","platform-login","登录"+p);
    a.href=officialLogin[p];a.target="_blank";a.rel="noopener noreferrer";
    a.title="在官方创作中心登录，返回工作台后添加主页链接";
    return a;
  }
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
    document.dispatchEvent(new CustomEvent("studio:view",{detail:view}));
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
    const cards=accounts().map(account=>{
      const p=account.platform,id=accountId(account);
      const card=node("article","card platform-account");
      card.append(node("span","tag",data.activeAccountId===id?"当前运营":p),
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
      edit.addEventListener("click",()=>openPlatform(id));
      const select=node("button","",data.activeAccountId===id?"当前账号":"设为当前");
      select.disabled=data.activeAccountId===id;
      select.addEventListener("click",()=>{data.activeAccountId=id;data.activePlatform=p;studio.save();studio.notice("已切换至"+p);});
      const collect=node("button","","采集公开资料");
      collect.addEventListener("click",()=>openCollect(id));
      const login=loginLink(p);if(login)actions.append(login);
      actions.append(edit,select,collect);card.append(actions);
      if(account.collection)card.append(node("p","hook",account.collection));
      return card;
    });
    platforms.filter(p=>!accounts().some(a=>a.platform===p)).forEach(p=>{
      const card=node("article","card platform-account");
      card.append(node("h3","",p),node("p","","尚未添加账号"));
      const b=node("button","","＋ 添加"+p+"账号");
      b.addEventListener("click",()=>openPlatform("",p));
      const actions=node("div","actions"),login=loginLink(p);if(login)actions.append(login);
      actions.append(b);card.append(actions);cards.push(card);
    });
    host.replaceChildren(...cards);
  }
  function openPlatform(id="",p="抖音",url=""){
    editingId=id;
    const f=$("platformform"),a=findAccount(id)||{};
    f.reset();
    f.elements.platform.value=a.platform||p;
    ["name","url","position","notes"].forEach(k=>{f.elements[k].value=a[k]||"";});
    if(!id&&url)f.elements.url.value=url;
    $("platformhead").textContent=id?"编辑平台账号":"添加平台账号";
    $("removeplatform").hidden=!id;
    $("platformdialog").showModal();
  }
  $("addplatform").addEventListener("click",()=>openPlatform());
  window.PlatformAccounts={add:(p,url)=>{switchView("account");openPlatform("",p,url);}};
  $("platformform").addEventListener("submit",e=>{
    e.preventDefault();
    const f=e.currentTarget.elements,data=studio.getData(),old=findAccount(editingId)||{};
    if(!editingId&&accounts().length>=30){studio.notice("最多保存 30 个账号");return;}
    const a={...old,id:editingId||("account-"+Date.now()+"-"+Math.random().toString(36).slice(2,9)),platform:f.platform.value};
    ["name","url","position","notes"].forEach(k=>{a[k]=f[k].value.trim();});
    if(a.url){
      const link=a.url.match(/https:\/\/[^\s，。；！]+/i);
      if(link)a.url=link[0].replace(/[)）】>]+$/,"");
    }
    if(!a.name&&!a.url){studio.notice("请填写账号名称或主页链接。");return;}
    if(a.url){
      try{const u=new URL(a.url);if(u.protocol!=="https:"||u.username||u.password)throw new Error();}
      catch(e){studio.notice("请填写有效的 HTTPS 主页链接。");return;}
    }
    data.platformAccounts=[...accounts().filter(x=>accountId(x)!==editingId),a];
    if(data.activeAccountId===editingId)data.activePlatform=a.platform;
    $("platformdialog").close();studio.save();studio.notice("账号档案已保存");
  });
  $("removeplatform").addEventListener("click",()=>{
    if(!editingId||!confirm("删除这个账号及其采集记录？"))return;
    const data=studio.getData();data.platformAccounts=accounts().filter(a=>accountId(a)!==editingId);
    if(data.activeAccountId===editingId){data.activeAccountId="";data.activePlatform="";}
    $("platformdialog").close();studio.save();studio.notice("账号已删除");
  });
  let collectToken="",collectBusy=false;
  async function openCollect(id){
    const a=findAccount(id);if(!a)return;
    collectId=id;collectToken="";$("collectform").reset();
    $("collectaccount").textContent=a.platform+" · "+(a.name||a.url);
    $("collectquery").value=a.query||"";
    $("collectresult").value=a.collection||"";
    $("collectsubmit").disabled=true;
    $("collectmode").textContent="正在检查 DeepSeek 服务…";
    $("collectdialog").showModal();
    if(window.STUDIO_STATIC_SITE||location.protocol==="file:"){
      $("collectmode").textContent="当前是静态网页，无法调用 DeepSeek 或读取网页。请使用已配置模型的本地或托管工作台。";return;
    }
    try{
      const r=await fetch("/api/status",{cache:"no-store"}),s=await r.json();
      if(collectId!==id)return;
      if(!r.ok||!s.providers?.deepseek?.configured||!s.token)throw new Error();
      collectToken=s.token;$("collectsubmit").disabled=false;
      $("collectmode").textContent="DeepSeek 已配置。填写采集目标后开始。";
    }catch(e){
      if(collectId===id)$("collectmode").textContent="DeepSeek 未配置或服务不可用，请先在模型配置中设置。";
    }
  }
  $("collectform").addEventListener("submit",async e=>{
    e.preventDefault();
    const a=findAccount(collectId),id=collectId,query=$("collectquery").value.trim(),text=$("collecttext").value.trim();
    if(!a||!collectToken||collectBusy||!query)return;
    if(!a.url&&!text){$("collectmode").textContent="请先填写账号主页链接，或补充公开资料。";return;}
    collectBusy=true;$("collectsubmit").disabled=true;$("collectmode").textContent="正在读取公开资料并交给 DeepSeek 整理…";
    try{
      const r=await fetch("/api/account-collect",{method:"POST",headers:{"content-type":"application/json","x-studio-token":collectToken},
        body:JSON.stringify({platform:a.platform,url:a.url||"",query,text})});
      const result=await r.json();if(!r.ok)throw new Error(result.error||"采集失败");
      if(collectId===id){
        $("collectresult").value=result.result;
        $("collectmode").textContent=result.warning||"整理完成，请核对来源后保存。";
      }
    }catch(err){if(collectId===id)$("collectmode").textContent=err.message||"采集失败，请检查服务。";}
    finally{collectBusy=false;$("collectsubmit").disabled=!collectToken;}
  });
  $("collectsave").addEventListener("click",()=>{
    const a=findAccount(collectId);if(!a)return;
    const result=$("collectresult").value.trim();if(!result){studio.notice("暂无整理结果。");return;}
    a.collection=result;a.query=$("collectquery").value.trim();a.collectedAt=new Date().toISOString();
    $("collectdialog").close();studio.save();studio.notice("采集结果已保存");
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
  $("quicksettings").textContent="账号管理 / 添加";
  $("quicksettings").addEventListener("click",()=>switchView("account"));
  $("quickaddaccount").addEventListener("click",()=>{switchView("account");openPlatform("",platform||"抖音");});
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

(() => {
  "use strict";
  const studio=window.TopicStudio, $=id=>document.getElementById(id);
  const node=(tag,cls,txt)=>{
    const n=document.createElement(tag);
    if(cls) n.className=cls;
    if(txt!==undefined) n.textContent=txt;
    return n;
  };
  const groups=[
    ["对标信息",[
      ["title","视频 / 笔记标题","text",true],["platform","平台","select",false,["","抖音","小红书","视频号","快手","B站","其他"]],
      ["account","发布账号","text"],["url","原内容链接","url"],["published","发布日期","date"],
      ["followers","观察时账号粉丝数","number"],["role","对标用途","select",false,["候选","主对标","备用对标","归档"]],
      ["notes","来源说明 / 观察记录","area"]
    ]],
    ["筛选依据",[
      ["sameNiche","同领域","select",false,["待确认","是","否"]],
      ["sameAudience","同受众","select",false,["待确认","是","否"]],
      ["sameScale","账号体量接近","select",false,["待确认","是","否"]],
      ["scaleNote","体量比较依据","area"],["metric","同口径观察指标","select",false,["未记录","点赞","收藏","评论","播放"]],
      ["firstDate","首次观察日期","date"],["firstValue","首次指标值","number"],
      ["lastDate","再次观察日期","date"],["lastValue","再次指标值","number"]
    ]],
    ["站到用户一侧",[
      ["stop","停留：哪句话或画面让人停下来？","area"],
      ["identify","代入：哪个词或场景让人想到自己？","area"],
      ["expect","期待：观众想从后面得到什么？","area"],
      ["act","行动：为什么愿意收藏、评论或转发？","area"]
    ]],
    ["八层拆解",[
      ["layer1","1 · 选题与用户：表面主题、真正面向谁","area"],
      ["layer2","2 · 核心关键词：人群、利益、痛点、场景","area"],
      ["layer3","3 · 完整开头：首帧、首句、前三秒承诺","area"],
      ["layer4","4 · 逐句功能：每段做什么，如何推进","area"],
      ["layer5","5 · 留人与兑现：何时给答案，是否兑现","area"],
      ["layer6","6 · 情绪与传播：触发点及可能的行动","area"],
      ["layer7","7 · 画面功能：抓眼、信任、解释、情绪","area"],
      ["layer8","8 · 数据诊断：可见数据、缺失项与假设","area"]
    ]],
    ["两道审核",[
      ["spread","传播审核：停留、相信、行动的依据","area"],
      ["fact","事实审核：人物、数据、经历、授权的来源","area"]
    ]]
  ];
  const names=groups.flatMap(g=>g[1].map(f=>f[0]));
  const form=$("refform");
  let editing=null,transferring=null;
  function makeField([name,label,type,required,options]){
    const wrap=node("label","",label);
    let input;
    if(type==="area"){input=node("textarea");input.rows=2;}
    else if(type==="select"){
      input=node("select");
      options.forEach(v=>{const o=node("option","",v||"请选择");o.value=v;input.append(o);});
    } else {
      input=node("input");input.type=type;
      if(type==="number"){input.min="0";input.step="1";}
    }
    input.name=name;input.required=!!required;wrap.append(input);return wrap;
  }
  groups.forEach(([label,fields],i)=>{
    const section=node("details","ref-group");section.open=i===0;
    section.append(node("summary","",label));
    const body=node("div","ref-fields");
    fields.forEach(f=>body.append(makeField(f)));
    section.append(body);$("reffields").append(section);
  });
  function refs(){
    if(!studio.getData().references) studio.getData().references=[];
    return studio.getData().references;
  }
  function today(){
    const d=new Date();
    return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
  }
  function recent(r){
    if(!r.published) return false;
    const p=new Date(r.published+"T00:00:00"),now=new Date();
    now.setHours(0,0,0,0);
    const days=Math.round((now-p)/86400000);
    return Number.isFinite(days)&&days>=0&&days<=90;
  }
  function growth(r){
    return !!(r.metric && r.metric!=="未记录" && r.firstDate && r.lastDate &&
      r.firstDate<r.lastDate && r.lastDate<=today() && (!r.published || r.firstDate>=r.published) &&
      r.firstValue!=="" && r.firstValue!==undefined && r.lastValue!=="" && r.lastValue!==undefined &&
      Number(r.firstValue)>=0 && Number(r.lastValue)>Number(r.firstValue));
  }
  function checks(r){
    return [
      ["同领域",r.sameNiche==="是",r.sameNiche==="否"],
      ["同受众",r.sameAudience==="是",r.sameAudience==="否"],
      ["体量接近",r.sameScale==="是",r.sameScale==="否"],
      ["近 90 天",recent(r),!!r.published&&!recent(r)],
      ["观察到增长",growth(r),false]
    ];
  }
  function complete(r){
    return ["stop","identify","expect","act","layer1","layer2","layer3","layer4","layer5","layer6","layer7","layer8","spread","fact"].every(k=>!!(r[k]||"").trim());
  }
  function openRef(id){
    editing=id;
    const r=refs().find(x=>x.id===id)||{};
    form.reset();
    names.forEach(k=>{if(r[k])form.elements[k].value=r[k];});
    $("refhead").textContent=id?"编辑对标":"收集对标";
    $("removeref").hidden=!id;
    form.querySelectorAll("details").forEach((d,i)=>{d.open=i===0;});
    $("refeditor").showModal();
  }
  $("addref").addEventListener("click",()=>openRef(null));
  form.addEventListener("submit",e=>{
    e.preventDefault();
    const r={...refs().find(x=>x.id===editing),id:editing||("ref-"+Date.now()+"-"+Math.random().toString(36).slice(2,8))};
    names.forEach(k=>{r[k]=form.elements[k].value.trim();});
    if(!r.title){studio.notice("请填写标题");return;}
    const others=refs().filter(x=>x.id!==r.id);
    const limit=r.role==="主对标"?1:r.role==="备用对标"?2:Infinity;
    if(others.filter(x=>x.role===r.role).length>=limit){
      studio.notice("主对标最多 1 条，备用对标最多 2 条。请先调整其他记录。");
      form.querySelectorAll("details")[0].open=true;return;
    }
    if(r.url && others.some(x=>x.url===r.url)){studio.notice("该链接已在对标库中，请编辑已有记录。");return;}
    const i=refs().findIndex(x=>x.id===r.id);
    if(i<0) refs().push(r);else refs()[i]=r;
    $("refeditor").close();studio.save();studio.notice("对标已保存");
  });
  $("removeref").addEventListener("click",()=>{
    if(!editing || !confirm("删除这条对标记录？已生成的选题将保留。")) return;
    studio.getData().references=refs().filter(r=>r.id!==editing);
    $("refeditor").close();studio.save();studio.notice("对标已删除");
  });
  const templates={
    "问题解决型":"痛点 → 原因 → 方法 → 结果或验证",
    "经验分享型":"真实经历 → 过程 → 收获 → 建议",
    "案例解析型":"案例背景 → 关键动作 → 可借鉴的点",
    "认知提升型":"原有认知 → 新视角 → 行动建议"
  };
  window.ReferenceWorkflow={open:openRef,transfer:openTransfer};
  function openTransfer(r){
    transferring=r.id;
    $("transferform").reset();
    $("transferhint").textContent="参考结构：《"+r.title+"》。填写自己的主题和真实素材。";
    $("transfer").showModal();
  }
  $("transferform").addEventListener("submit",e=>{
    e.preventDefault();
    const r=refs().find(x=>x.id===transferring),f=e.currentTarget.elements;
    if(!r) return;
    const title=f.title.value.trim(),material=f.material.value.trim(),structure=f.structure.value;
    if(!title||!material){studio.notice("请填写自己的标题与真实素材。");return;}
    const draft={
      title,structure,material,refId:r.id,platform:studio.getData().profile.platform||"",
      source:"对标结构参考："+r.title+" · "+r.url,
      outline:studio.outline(structure,material),
      factCheck:f.factCheck.value.trim(),reason:"参考结构已拆解；原创素材与传播假设待审核。",
      ratings:[3,3,2,3,3]
    };
    $("transfer").close();studio.draft(draft);
  });
  function render(){
    const list=refs(),host=$("refcards");
    if(!list.length){
      host.replaceChildren(node("div","empty","还没有对标记录。先收集同领域、同受众的近期内容，再填写观察依据。"));return;
    }
    host.replaceChildren(...list.map(r=>{
      const card=node("article","card refcard"),top=node("div","card-top");
      top.append(node("span","tag",r.role||"候选"),node("span","hint",r.platform||"平台待填"));
      card.append(top,node("h3","",r.title),node("p","",r.account||"账号待填"));
      const c=checks(r);
      card.append(node("p","",c.map(([label,ok,no])=>label+"："+(ok?"通过":no?"不符":"待确认")).join(" · ")));
      const ready=c.every(x=>x[1])&&complete(r)&&!!r.account&&/^https?:\/\//i.test(r.url||"");
      card.append(node("p","hook",ready?"筛选与拆解齐全":"初步记录：补齐来源、筛选依据及拆解后再判断"));
      if(r.url){
        try{
          const u=new URL(r.url);
          if(["http:","https:"].includes(u.protocol)){
            const a=node("a","","查看原内容");a.href=u.href;a.target="_blank";a.rel="noopener noreferrer";card.append(a);
          }
        }catch(e){}
      }
      const actions=node("div","actions");
      const edit=node("button","","编辑拆解");edit.addEventListener("click",()=>openRef(r.id));
      const transfer=node("button","","生成草稿");transfer.disabled=!ready;
      transfer.title=ready?"基于结构填写自己的素材":"请先补齐来源、筛选依据、用户视角、八层拆解和两道审核";
      transfer.addEventListener("click",()=>openTransfer(r));
      actions.append(edit,transfer);card.append(actions);return card;
    }));
  }
  document.addEventListener("studio:render",render);
  render();
})();

(() => {
  "use strict";
  const $=id=>document.getElementById(id),studio=window.TopicStudio,schema=window.AnalysisSchema;
  const columns=[
    ...schema.fields.slice(0,10),
    ["followers","粉丝数"],["metric","观察指标"],["firstDate","首次观察"],["firstValue","首次值"],
    ["lastDate","再次观察"],["lastValue","再次值"],["notes","来源备注"],
    ...schema.fields.slice(10)
  ];
  let selected="",committing=false,server=null;
  const node=(tag,cls,txt)=>{
    const n=document.createElement(tag);if(cls)n.className=cls;if(txt!==undefined)n.textContent=txt;return n;
  };
  function refs(){return studio.getData().references||(studio.getData().references=[]);}
  function current(){return refs().find(r=>r.id===selected);}
  function newRef(){
    return {id:"ref-"+Date.now()+"-"+Math.random().toString(36).slice(2,9),title:"未命名视频",role:"候选"};
  }
  function commit(){
    committing=true;
    try{studio.save();}finally{committing=false;}
    $("sheetcount").textContent=refs().length+" 行";
  }
  function select(id){
    selected=id;
    $("refsheet").querySelectorAll("tbody tr").forEach(tr=>{
      const radio=tr.querySelector("input[type=radio]");
      if(!radio)return; // The empty state row has no selection control.
      const active=tr.dataset.id===id;tr.classList.toggle("selected-row",active);
      radio.checked=active;
    });
    $("sheetai").disabled=!current();$("sheetedit").disabled=!current();
  }
  function render(){
    const list=refs(),table=$("refsheet"),head=node("tr");
    head.append(node("th","row-index","#"));
    columns.forEach(([,label])=>head.append(node("th","",label)));
    table.tHead.replaceChildren(head);
    const rows=list.map((r,i)=>{
      const tr=node("tr");tr.dataset.id=r.id;
      const index=node("th","row-index"),label=node("label","row-select"),radio=node("input");
      radio.type="radio";radio.name="selectedref";radio.checked=r.id===selected;
      radio.setAttribute("aria-label","选择第 "+(i+1)+" 行");
      label.append(radio,node("span","",String(i+1)));index.append(label);tr.append(index);
      tr.classList.toggle("selected-row",r.id===selected);
      tr.addEventListener("click",()=>select(r.id));
      columns.forEach(([key,label],col)=>{
        const td=node("td",col===0?"title-cell":""),input=node("textarea");
        input.value=r[key]||"";input.rows=2;input.setAttribute("aria-label","第 "+(i+1)+" 行 "+label);
        input.dataset.col=col;input.dataset.row=i;
        input.addEventListener("focus",()=>select(r.id));
        input.addEventListener("change",()=>{
          const v=input.value.trim();
          if(key==="title"&&!v){input.value=r.title;return;}
          r[key]=v;commit();
        });
        input.addEventListener("paste",e=>{
          const text=e.clipboardData.getData("text/plain");
          if(!text.includes("\t"))return;
          e.preventDefault();
          const lines=text.replace(/\r/g,"").replace(/\n$/,"").split("\n").map(s=>s.split("\t"));
          lines.forEach((cells,ri)=>{
            const idx=i+ri;
            if(!list[idx])list.push(newRef());
            cells.forEach((v,ci)=>{
              const field=columns[col+ci];if(field&&(field[0]!=="title"||v.trim()))list[idx][field[0]]=v.trim();
            });
          });
          commit();render();
        });
        td.append(input);tr.append(td);
      });
      return tr;
    });
    table.tBodies[0].replaceChildren(...rows);
    if(!list.length){
      const tr=node("tr"),td=node("td","sheet-empty","暂无记录，点击「新增行」开始。");
      td.colSpan=columns.length+1;tr.append(td);table.tBodies[0].append(tr);
    }
    if(!current())selected=list[0]?.id||"";
    select(selected);$("sheetcount").textContent=list.length+" 行";
  }
  $("sheetadd").addEventListener("click",()=>{
    const r=newRef();refs().push(r);selected=r.id;commit();render();
    const rows=$("refsheet").tBodies[0].rows;
    const first=rows[rows.length-1]?.querySelector("textarea");
    if(first){first.focus();first.select();}
  });
  $("sheetedit").addEventListener("click",()=>{if(current())window.ReferenceWorkflow.open(selected);});
  $("sheetexport").addEventListener("click",()=>{
    const cell=v=>{
      let s=String(v||"");if(s.trimStart()&&"=+@-".includes(s.trimStart()[0]))s="'"+s;
      return '"'+s.replace(/"/g,'""')+'"';
    };
    const csv=[columns.map(c=>c[1]),...refs().map(r=>columns.map(([k])=>r[k]||""))].map(row=>row.map(cell).join(",")).join("\r\n");
    const url=URL.createObjectURL(new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"}));
    const a=node("a");a.href=url;a.download="视频拆解表.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  document.addEventListener("studio:render",()=>{if(!committing)render();});
  render();
  let frames=[],analysisId="",busy=false,pendingRef=null;
  const analysisRef=()=>refs().find(x=>x.id===analysisId)||(pendingRef?.id===analysisId?pendingRef:null);
  const providers={doubao:"豆包",deepseek:"DeepSeek",openai:"GPT",claude:"Claude",workbuddy:"WorkBuddy"};
  function providerSelect(){
    const sel=$("provider"),old=sel.value;
    sel.replaceChildren(...Object.entries(providers).map(([k,label])=>{
      const o=node("option","",label+(server?(server.providers[k].configured?" · 已配置":" · 未连接"):""));o.value=k;return o;
    }));
    if(old&&providers[old]&&(!server||server.providers[old]?.configured))sel.value=old;
    else {
      let saved="";try{saved=localStorage.getItem("studio-model")||"";}catch(e){}
      const preferred=providers[saved]&&server?.providers[saved]?.configured?saved:
        ["deepseek",...Object.keys(providers)].find(k=>server?.providers[k]?.configured);
      if(preferred)sel.value=preferred;
    }
    providerInfo();
  }
  function providerInfo(){
    const k=$("provider").value,p=server?.providers[k];
    $("providerinfo").textContent=window.STUDIO_STATIC_SITE?"网页模式可复制提示词并手动粘贴模型结果。":p?.configured
      ?"模型 ID："+p.model+" · "+(p.vision?"已启用画面输入":"仅文字输入")
      :k==="workbuddy"?"可复制提示词到 WorkBuddy，手动粘贴结果；兼容接口需在本地配置。":"尚未连接 API。请通过启动脚本打开本地服务并配置 .env，或复制提示词手动使用。";
    $("sendframes").disabled=!(p?.configured&&p.vision);
    $("sendframes").checked=!!(p?.configured&&p.vision&&frames.length);
    $("analyzebtn").disabled=busy||!p?.configured;
    $("linkbtn").disabled=busy||(!window.STUDIO_STATIC_SITE&&!p?.configured);
  }
  function configRender(){
    $("modelbanner").textContent=server?(server.hosted?"服务器模型连接：":"本地模型连接：")+Object.entries(providers).map(([k,v])=>v+" "+(server.providers[k].configured?"已配置":"未配置")).join(" · ")
      :"当前为静态页面。要直接调用模型，请双击「启动工作台.cmd」并打开终端显示的本地地址。";
    if(window.STUDIO_STATIC_SITE){
      $("modelbanner").textContent="网页模式：可复制拆解提示词到模型应用，再粘贴 JSON 结果。自动调用需要共享工作区服务。";
    }else if(!server){
      const a=node("a","","打开已连接模型的本地工作台");a.href="http://127.0.0.1:8765/";
      $("modelbanner").replaceChildren(document.createTextNode("当前为静态页面。 "),a,document.createTextNode("；如打不开，请双击「启动工作台.cmd」。"));
    }
    $("configstatus").replaceChildren(...Object.entries(providers).map(([k,v])=>node("span","config-badge",v+" · "+(server?.providers[k].configured?"已配置":"未配置"))));
    providerSelect();
  }
  const consoles={doubao:["火山方舟控制台","https://console.volcengine.com/ark"],deepseek:["DeepSeek API 控制台","https://platform.deepseek.com/api_keys"],openai:["OpenAI API 密钥页面","https://platform.openai.com/api-keys"],claude:["Claude API 密钥页面","https://platform.claude.com/keys/api-keys"]};
  function loadConfig(){
    const id=$("configprovider").value,p=server?.providers[id],link=consoles[id];
    $("configkey").value="";$("configkey").placeholder=p?.hasKey?"已保存密钥，留空保留":"填写该服务的 API 密钥";
    $("configmodel").value=p?.model||"";$("configvision").checked=!!p?.vision;
    $("configbase").value=p?.base||"";$("baselabel").hidden=id!=="workbuddy";
    $("modelids").replaceChildren();$("configmessage").textContent="";
    if(link){const a=node("a","",link[0]+" ↗");a.href=link[1];a.target="_blank";a.rel="noopener noreferrer";$("consolelink").replaceChildren(a);}
    else $("consolelink").textContent="若你的 WorkBuddy 部署提供兼容 API，请向服务提供方获取基址、密钥和模型 ID。";
    $("configmode").textContent=server?"在此保存配置后，即可在拆解窗口手动切换模型。":"当前为静态页面。请双击「启动工作台.cmd」，打开终端显示的本地地址。";
    $("configform").hidden=!!server?.hosted||!!window.STUDIO_STATIC_SITE;
    if(window.STUDIO_STATIC_SITE){
      $("configmode").textContent="网页模式不保存 API 密钥。请在已部署的共享工作区配置模型，或在拆解窗口使用手动交接。";
      return;
    }
    if(server?.hosted)$("configmode").textContent="模型由服务器管理员通过环境变量配置；拆解时可随时切换已配置的模型。";
    if(!server){
      const a=node("a","","打开本地工作台 ↗");a.href="http://127.0.0.1:8765/";
      $("configmode").append(document.createTextNode(" "),a);
    }
    $("saveconfig").disabled=!server;$("listmodels").disabled=!server||!p?.hasKey||id==="workbuddy";
  }
  $("modelsettings").addEventListener("click",()=>{loadConfig();$("configdialog").showModal();});
  $("configprovider").addEventListener("change",loadConfig);
  $("configdialog").addEventListener("close",()=>{$("configkey").value="";});
  $("configform").addEventListener("submit",async e=>{
    e.preventDefault();if(!server)return;
    const id=$("configprovider").value;
    const body={provider:id,key:$("configkey").value,model:$("configmodel").value,vision:$("configvision").checked};
    if(id==="workbuddy")body.base=$("configbase").value;
    $("saveconfig").disabled=true;$("configprovider").disabled=true;
    try{server=await api("/api/config",JSON.stringify(body),"application/json");configRender();loadConfig();$("configmessage").textContent="已保存到本机。配置状态不代表接口已验证。";}
    catch(err){$("configmessage").textContent=err.message;}
    finally{$("saveconfig").disabled=false;$("configprovider").disabled=false;}
  });
  $("listmodels").addEventListener("click",async()=>{
    const id=$("configprovider").value;$("listmodels").disabled=true;$("configprovider").disabled=true;
    try{
      const data=await api("/api/models",JSON.stringify({provider:id}),"application/json");
      $("modelids").replaceChildren(...data.models.map(m=>{const o=node("option");o.value=m;return o;}));
      $("configmessage").textContent=data.models.length?"已获取 "+data.models.length+" 个模型 ID，可在模型输入框选择或输入。":"服务未返回模型 ID，请在控制台填写。";
    }catch(err){$("configmessage").textContent=err.message;}
    finally{$("listmodels").disabled=false;$("configprovider").disabled=false;}
  });
  $("provider").addEventListener("change",()=>{
    try{localStorage.setItem("studio-model",$("provider").value);}catch(e){}
    providerInfo();
  });
  function openAnalysis(r,draft=false){
    if(!r||busy)return;
    pendingRef=draft?r:null;analysisId=r.id;frames=[];
    $("aimeta").textContent=draft?"粘贴链接即可创建拆解记录。":"当前行："+r.title;
    $("videourl").value=r.url||"";$("linkstatus").textContent="";$("manualdetails").open=false;
    $("videofile").value="";$("subtitlefile").value="";$("framepreview").replaceChildren();
    $("transcript").value=r.transcript||"";$("ainotes").value=r.notes||"";
    $("airesult").value="";$("overwrite").checked=false;$("handoffdetails").hidden=true;
    providerSelect();$("modeldialog").showModal();
  }
  $("sheetai").addEventListener("click",()=>openAnalysis(current()));
  $("linkadd").addEventListener("click",()=>openAnalysis(newRef(),true));
  $("modeldialog").addEventListener("cancel",e=>{if(busy)e.preventDefault();});
  $("modeldialog").addEventListener("close",()=>{pendingRef=null;});
  function setBusy(value){
    busy=value;$("provider").disabled=value;$("videourl").disabled=value;
    document.querySelector('[data-close="modeldialog"]').disabled=value;
    providerInfo();
  }
  $("linkbtn").addEventListener("click",async()=>{
    const r=analysisRef(),provider=$("provider").value,url=$("videourl").value.trim();
    if(!r||busy)return;
    if(!url){$("linkstatus").textContent="请先粘贴视频链接。";return;}
    if(window.STUDIO_STATIC_SITE){
      try{
        const parsed=new URL(url);
        if(parsed.protocol!=="https:"||parsed.username||parsed.password)throw new Error();
      }catch(e){$("linkstatus").textContent="请输入有效的 HTTPS 视频链接。";return;}
      r.url=url;
      if(pendingRef===r){refs().push(r);pendingRef=null;selected=r.id;}
      studio.save();render();$("manualdetails").open=true;
      $("handoffdetails").hidden=false;$("handoffdetails").open=true;
      $("copyprompt").click();
      $("linkstatus").textContent="链接已建档。将提示词和视频交给支持读取链接的模型，再粘贴 JSON 写入表格。";
      return;
    }
    if(!server?.providers[provider]?.configured){$("linkstatus").textContent="请先配置模型。";return;}
    setBusy(true);$("linkstatus").textContent="正在提交…";
    try{
      const started=await api("/api/link-start",JSON.stringify({url,provider}),"application/json");
      let status;
      do{
        await new Promise(resolve=>setTimeout(resolve,2500));
        status=await api("/api/link-status",JSON.stringify({id:started.id}),"application/json");
        $("linkstatus").textContent=status.message;
      }while(status.state==="running");
      if(status.state!=="done")throw new Error(status.message||"拆解失败");
      const data=status.result;
      if(pendingRef===r){refs().push(r);pendingRef=null;selected=r.id;}
      r.url=url;if(!r.title||r.title==="未命名视频")r.title=data.title||"视频拆解";
      schema.output.forEach(k=>{
        if(typeof data.result[k]==="string"&&($("overwrite").checked||!r[k]))r[k]=data.result[k];
      });
      r.transcript=data.transcript||"";
      if(data.notes&&!String(r.notes||"").includes(data.notes))r.notes=[r.notes,data.notes].filter(Boolean).join("\n");
      studio.save();render();setBusy(false);$("modeldialog").close();studio.notice("拆解已写入表格，请核实事实。");
    }catch(err){$("linkstatus").textContent=err.message||"拆解失败，请重试。";}
    finally{setBusy(false);}
  });
  $("videofile").addEventListener("change",()=>{
    frames=[];$("framepreview").replaceChildren();providerInfo();
  });
  $("subtitlefile").addEventListener("change",async e=>{
    const f=e.target.files[0];if(f)$("transcript").value=await f.text();
  });
  function eventOnce(el,name,timeout=15000){
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>finish(new Error("视频读取超时")),timeout);
      const ok=()=>finish(),bad=()=>finish(new Error("浏览器无法解码该视频"));
      function finish(err){
        clearTimeout(timer);el.removeEventListener(name,ok);el.removeEventListener("error",bad);
        err?reject(err):resolve();
      }
      el.addEventListener(name,ok,{once:true});el.addEventListener("error",bad,{once:true});
    });
  }
  $("framesbtn").addEventListener("click",async()=>{
    const file=$("videofile").files[0];if(!file){studio.notice("请先选择视频。");return;}
    const v=document.createElement("video"),url=URL.createObjectURL(file);
    v.preload="auto";v.muted=true;$("framesbtn").disabled=true;
    try{
      const loaded=eventOnce(v,"loadedmetadata");v.src=url;await loaded;
      if(!Number.isFinite(v.duration)||v.duration<=0||!v.videoWidth)throw new Error("视频时长或尺寸无效");
      const canvas=document.createElement("canvas"),ratio=Math.min(1,800/v.videoWidth,800/v.videoHeight);
      canvas.width=Math.max(1,Math.round(v.videoWidth*ratio));canvas.height=Math.max(1,Math.round(v.videoHeight*ratio));
      const ctx=canvas.getContext("2d"),out=[];
      for(let i=0;i<6;i++){
        const time=v.duration*(i+0.25)/6,seek=eventOnce(v,"seeked");
        v.currentTime=time;await seek;
        ctx.drawImage(v,0,0,canvas.width,canvas.height);
        out.push({time:time.toFixed(1)+"s",data:canvas.toDataURL("image/jpeg",0.7)});
      }
      if($("videofile").files[0]!==file)return;
      frames=out;
      $("framepreview").replaceChildren(...out.map(f=>{
        const fig=node("figure"),img=node("img");img.src=f.data;img.alt=f.time;
        fig.append(img,node("figcaption","",f.time));return fig;
      }));
      providerInfo();studio.notice("已在本地抽帧");
    }catch(e){studio.notice(e.message+"，可改用字幕拆解。");}
    finally{v.removeAttribute("src");v.load();URL.revokeObjectURL(url);$("framesbtn").disabled=false;}
  });
  async function api(route,body,type){
    if(!server)throw new Error("请先启动本地服务并配置模型");
    const r=await fetch(route,{method:"POST",headers:{"x-studio-token":server.token,"content-type":type},body});
    const data=await r.json();if(!r.ok)throw new Error(data.error||"请求失败");return data;
  }
  $("transcribebtn").addEventListener("click",async()=>{
    const f=$("videofile").files[0];
    if(!server?.transcription){studio.notice("请先配置 OpenAI API 密钥。");return;}
    if(!f||f.size>24*1024*1024){studio.notice("请选择不超过 24 MB 的音视频文件。");return;}
    if(!confirm("将音视频发送到 OpenAI 转写，可能产生费用。继续？"))return;
    $("transcribebtn").disabled=true;
    try{
      const res=await api("/api/transcribe",f,f.type||"application/octet-stream");
      $("transcript").value=res.text;studio.notice("转写完成，请检查字幕。");
    }catch(e){studio.notice(e.message);}
    finally{$("transcribebtn").disabled=false;}
  });
  $("analyzebtn").addEventListener("click",async()=>{
    const r=analysisRef(),provider=$("provider").value;
    if(!r||busy||!server?.providers[provider].configured)return;
    const useFrames=$("sendframes").checked&&server.providers[provider].vision;
    if(!confirm("将字幕、备注"+(useFrames?"和已抽取画面":"")+"发送至 "+providers[provider]+"，可能产生 API 费用。继续？"))return;
    const transcript=$("transcript").value.trim(),images=useFrames?frames:[];
    if(!transcript&&!images.length){studio.notice("请提供字幕或可发送的画面。");return;}
    const target=analysisId;
    busy=true;$("provider").disabled=true;providerInfo();$("analyzebtn").textContent="拆解中…";
    try{
      const data=await api("/api/analyze",JSON.stringify({
        provider,title:r.title,notes:$("ainotes").value,transcript,frames:images
      }),"application/json");
      if(analysisId===target){$("airesult").value=JSON.stringify(data.result,null,2);studio.notice("结果已生成，请检查后写入。");}
    }catch(e){studio.notice(e.message||"模型调用失败");}
    finally{busy=false;$("provider").disabled=false;$("analyzebtn").textContent="发送并拆解";providerInfo();}
  });
  $("copyprompt").addEventListener("click",async()=>{
    const r=analysisRef();if(!r)return;
    const prompt=schema.instruction+"\n\n视频标题："+r.title+"\n来源："+(r.url||"")+
      "\n观察备注："+$("ainotes").value+"\n字幕：\n"+$("transcript").value+
      "\n如需分析画面，请在目标应用中自行附上有权使用的视频或截图。";
    $("handoffdetails").hidden=false;$("handoffdetails").open=true;$("handofftext").value=prompt;
    try{await navigator.clipboard.writeText(prompt);studio.notice("提示词已复制，可粘贴到所选应用。");}
    catch(e){$("handofftext").focus();$("handofftext").select();studio.notice("请手动复制提示词。");}
  });
  $("applyresult").addEventListener("click",()=>{
    const r=analysisRef();if(!r)return;
    try{
      let text=$("airesult").value.trim(),fence=String.fromCharCode(96).repeat(3);
      if(text.startsWith(fence))text=text.slice(text.indexOf("\n")+1).replace(new RegExp(fence+"\\s*$"),"").trim();
      const obj=JSON.parse(text);
      if(!obj||!schema.output.some(k=>typeof obj[k]==="string"&&obj[k].trim()))throw new Error("invalid");
      if($("overwrite").checked&&!confirm("覆盖选中行已有的拆解字段？"))return;
      schema.output.forEach(k=>{
        if(typeof obj[k]==="string"&&obj[k].trim()&&($("overwrite").checked||!r[k]))r[k]=obj[k].trim().slice(0,12000);
      });
      r.transcript=$("transcript").value.slice(0,100000);r.notes=$("ainotes").value.slice(0,10000);
      if(pendingRef===r){refs().push(r);pendingRef=null;selected=r.id;}
      $("modeldialog").close();studio.save();studio.notice("拆解结果已写入表格，请核实事实。");
    }catch(e){studio.notice("请粘贴有效的 JSON 对象，字段需为字符串。");}
  });
  configRender();
  if(window.STUDIO_STATIC_SITE){
    $("linkbtn").textContent="链接建档并复制提示词";
    $("linkadd").textContent="链接建档";
    $("providerinfo").textContent="网页模式使用手动交接；自动拆解请打开共享工作区。";
  }
  if(!window.STUDIO_STATIC_SITE&&["http:","https:"].includes(location.protocol)){
    fetch("/api/status").then(r=>{if(!r.ok)throw new Error();return r.json();}).then(s=>{
      if(!s.providers||!s.token)throw new Error();
      server=s;configRender();
    }).catch(()=>{});
  }
})();

// Load the workspace before the UI so another device never starts with stale data.
(async()=>{
  const main=document.querySelector("main");
  function banner(){
    const bar=document.createElement("div");bar.className="sync-bar";bar.setAttribute("role","status");
    const label=document.createElement("span"),retry=document.createElement("button"),reload=document.createElement("button"),logout=document.createElement("button");
    retry.textContent="重试同步";reload.textContent="刷新工作区";logout.textContent="退出登录";
    bar.append(label,retry,reload,logout);main.prepend(bar);
    return {label,retry,reload,logout};
  }
  function load(src){
    return new Promise((resolve,reject)=>{
      const script=document.createElement("script");script.src=src;script.onload=resolve;script.onerror=reject;document.body.append(script);
    });
  }
  try{
    if(!window.STUDIO_STATIC_SITE&&(location.protocol==="http:"||location.protocol==="https:")){
      let info;
      try{
        const response=await fetch("/api/workspace",{cache:"no-store"});
        if(response.status===401){location.replace("/login");return;}
        if(!response.ok)throw new Error();
        info=await response.json();
      }catch(e){
        if(!["127.0.0.1","localhost"].includes(location.hostname))throw e;
      }
      if(info?.mode==="hosted"){
        const status=await fetch("/api/status",{cache:"no-store"});
        if(!status.ok)throw new Error();
        const {token}=await status.json();
        let revision=info.revision,pending=null,sending=false,blocked=false,failed=false;
        const ui=banner();
        function display(message){
          ui.label.textContent=message;ui.retry.hidden=!failed||blocked;ui.reload.hidden=!failed;
        }
        async function flush(){
          if(sending||blocked||failed||pending===null)return;
          const snapshot=pending;pending=null;sending=true;display("正在同步…");
          try{
            const response=await fetch("/api/workspace",{method:"POST",headers:{"content-type":"application/json","x-studio-token":token},
              body:JSON.stringify({revision,data:JSON.parse(snapshot)})});
            const result=await response.json();
            if(!response.ok){blocked=response.status===409||response.status===401||response.status===403;throw new Error(result.error||"同步失败");}
            revision=result.revision;
          }catch(e){
            if(pending===null)pending=snapshot;
            failed=true;display(blocked?"同步已暂停。请先导出当前修改，再刷新工作区。":"同步失败，修改仍在此页面；请重试或导出备份。");
          }finally{sending=false;}
          if(!failed){display("云端工作区 · 已同步");if(pending!==null)flush();}
        }
        ui.retry.onclick=()=>{failed=false;flush();};
        ui.reload.onclick=()=>{if(confirm("刷新会丢弃尚未同步的修改，请先导出备份。继续？"))location.reload();};
        ui.logout.onclick=async()=>{
          if(sending||pending!==null){alert("请先完成同步或导出备份并刷新。");return;}
          try{
            const r=await fetch("/api/logout",{method:"POST",headers:{"x-studio-token":token}});
            if(r.ok)location.replace("/login");else display("退出失败，请刷新页面。");
          }catch(e){display("网络连接失败，请稍后重试。");}
        };
        window.addEventListener("beforeunload",e=>{if(sending||pending!==null){e.preventDefault();e.returnValue="";}});
        window.StudioRemote={data:info.data,save:data=>{pending=JSON.stringify(data);flush();},
          block:()=>{blocked=true;failed=true;display("工作区格式异常，请保留服务器备份并检查数据。");}};
        display("云端工作区 · 已连接");
      }else if(info&&info.mode!=="local")throw new Error();
    }
    if(!window.STUDIO_INLINE_SITE)
      for(const src of ["seed.js","app.js","workflow.js","navigation.js","platform-browser.js","analysis-schema.js","sheet.js"])await load(src);
    if(window.STUDIO_STATIC_SITE){
      const bar=document.createElement("div");bar.className="sync-bar";
      const label=document.createElement("span");label.textContent="网页工作区 · 数据保存在当前浏览器";
      const button=(text,fn)=>{const b=document.createElement("button");b.textContent=text;b.onclick=fn;return b;};
      bar.append(label,button("导出备份",()=>document.getElementById("export").click()),
        button("导入备份",()=>document.getElementById("import").click()),
        button("共享工作区",()=>{
          let saved="";try{saved=localStorage.getItem("studio-hosted-url")||"";}catch(e){}
          const value=prompt("输入已部署的共享工作区 HTTPS 地址",saved);
          if(!value)return;
          try{
            const url=new URL(value);
            if(url.protocol!=="https:"||url.username||url.password)throw new Error();
            try{localStorage.setItem("studio-hosted-url",url.href);}catch(e){}
            location.assign(url.href);
          }catch(e){alert("请输入有效的 HTTPS 地址。");}
        }));
      main.prepend(bar);
    }
  }catch(e){
    main.replaceChildren();
    const msg=document.createElement("p");msg.textContent="工作区加载失败，请检查网络并刷新页面。";main.append(msg);
  }
})();

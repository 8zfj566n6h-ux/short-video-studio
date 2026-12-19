// Official pages are loaded directly by the browser; no login data is read.
(() => {
  const $=id=>document.getElementById(id);
  const sites={
    "抖音":{home:"https://www.douyin.com/",creator:"https://creator.douyin.com/",
      hosts:["www.douyin.com","douyin.com","creator.douyin.com","v.douyin.com"]},
    "小红书":{home:"https://www.xiaohongshu.com/explore",creator:"https://creator.xiaohongshu.com/",
      hosts:["www.xiaohongshu.com","xiaohongshu.com","creator.xiaohongshu.com","xhslink.com"]}
  };
  let platform="抖音",address="";
  function open(value){
    let u;
    try{
      u=new URL(value);
      if(u.protocol!=="https:"||u.username||u.password||u.port||!sites[platform].hosts.includes(u.hostname))throw new Error();
    }catch(e){$("browserstatus").textContent="请输入所选平台的官方 HTTPS 地址。";return;}
    address=u.href;$("browserurl").value=address;
    $("browserexternal").href=address;
    $("browserlogin").href=sites[platform].creator;
    $("platformframe").src=address;
    $("platformframe").hidden=false;
    $("browserstatus").textContent="正在请求官方页面。如预览空白或无法登录，请在新标签页打开。";
  }
  function choose(p){
    platform=p;
    document.querySelectorAll("[data-browser-platform]").forEach(b=>{
      const selected=b.dataset.browserPlatform===p;
      b.classList.toggle("selected",selected);b.setAttribute("aria-pressed",String(selected));
    });
    open(sites[p].creator);
  }
  document.querySelectorAll("[data-browser-platform]").forEach(b=>b.addEventListener("click",()=>choose(b.dataset.browserPlatform)));
  $("browserhome").addEventListener("click",()=>open(sites[platform].home));
  $("browsercreator").addEventListener("click",()=>open(sites[platform].creator));
  $("browserstop").addEventListener("click",()=>{
    $("platformframe").removeAttribute("src");$("platformframe").hidden=true;
    $("browserstatus").textContent="预览已关闭。";
  });
  $("browserform").addEventListener("submit",e=>{e.preventDefault();open($("browserurl").value.trim());});
  $("browseradd").addEventListener("click",()=>window.PlatformAccounts?.add(platform,address));
  function init(){if(!address)choose(platform);}
  document.addEventListener("studio:view",e=>{if(e.detail==="browser")init();});
  if(location.hash==="#browser")init();
})();

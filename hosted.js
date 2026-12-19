// Single-user hosted mode. Put the service behind HTTPS and use a persistent volume.
const fs=require("node:fs");
const path=require("node:path");
const crypto=require("node:crypto");

function createHosted(token){
  if(process.env.STUDIO_HOSTED!=="true")return null;
  const origin=new URL(process.env.STUDIO_PUBLIC_ORIGIN||"");
  if(origin.protocol!=="https:"||origin.username||origin.password||origin.pathname!=="/"||origin.search||origin.hash)
    throw new Error("STUDIO_PUBLIC_ORIGIN must be an HTTPS origin");
  const password=process.env.STUDIO_PASSWORD||"";
  if(password.length<16)throw new Error("STUDIO_PASSWORD must contain at least 16 characters");
  const passwordHash=crypto.createHash("sha256").update(password).digest();
  const dir=path.resolve(process.env.STUDIO_DATA_DIR||path.join(__dirname,"studio-data"));
  fs.mkdirSync(dir,{recursive:true,mode:0o700});
  const file=path.join(dir,"workspace.json");
  let state={revision:0,data:null};
  if(fs.existsSync(file)){
    state=JSON.parse(fs.readFileSync(file,"utf8"));
    if(!Number.isSafeInteger(state.revision)||state.revision<1||!valid(state.data))
      throw new Error("Invalid workspace file; restore a backup before starting");
  }
  const sessions=new Map(),ttl=7*24*60*60*1000;
  let attempts=0,windowStart=Date.now();
  function valid(d){
    return !!d&&d.version===1&&!!d.profile&&typeof d.profile==="object"&&!Array.isArray(d.profile)&&
      Array.isArray(d.topics)&&d.topics.length<=10000&&d.topics.every(t=>t&&typeof t.id==="string"&&
        typeof t.title==="string"&&t.title.trim()&&Array.isArray(t.ratings)&&t.ratings.length===5&&
        t.ratings.every(n=>Number.isInteger(n)&&n>=1&&n<=5))&&
      (d.references===undefined||(Array.isArray(d.references)&&d.references.length<=10000&&
        d.references.every(r=>r&&typeof r.id==="string"&&typeof r.title==="string")))&&
      (d.platformAccounts===undefined||(Array.isArray(d.platformAccounts)&&d.platformAccounts.length<=30&&
        d.platformAccounts.every(a=>a&&["抖音","小红书","视频号"].includes(a.platform)&&
          ["id","name","url","position","notes","collection","collectedAt","query"].every(k=>a[k]===undefined||typeof a[k]==="string"))&&
        new Set(d.platformAccounts.map(a=>a.id||"legacy-"+a.platform)).size===d.platformAccounts.length))&&
      (d.activePlatform===undefined||["","抖音","小红书","视频号"].includes(d.activePlatform))&&
      (d.activeAccountId===undefined||typeof d.activeAccountId==="string");
  }
  function write(data,revision){
    if(!valid(data))throw Object.assign(new Error("工作区数据格式无效"),{status:400});
    if(revision!==state.revision)throw Object.assign(new Error("其他设备已更新数据，请先导出当前修改并刷新页面"),{status:409});
    const next={revision:state.revision+1,data};
    const tmp=file+"."+crypto.randomBytes(8).toString("hex")+".tmp";
    try{
      fs.writeFileSync(tmp,JSON.stringify(next),{mode:0o600,flag:"wx"});
      if(fs.existsSync(file))fs.copyFileSync(file,file+".bak");
      fs.renameSync(tmp,file);
    }finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp);}
    state=next;return state.revision;
  }
  const cookie="__Host-studio";
  function session(req){
    const value=(req.headers.cookie||"").split(";").map(s=>s.trim()).find(s=>s.startsWith(cookie+"="))?.slice(cookie.length+1);
    const until=sessions.get(value);
    if(!until||until<Date.now()){if(value)sessions.delete(value);return null;}
    return value;
  }
  function loginPage(res,error=""){
    res.writeHead(error?401:200,{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store"});
    res.end('<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>工作台登录</title><body style="font-family:system-ui;max-width:360px;margin:12vh auto;padding:20px"><h1>内容运营工作台</h1><p>请输入工作区密码。</p><form method="post" action="/login"><label>密码<input name="password" type="password" autocomplete="current-password" required style="display:block;width:95%;padding:10px;margin:8px 0"></label><button style="padding:9px 22px">登录</button></form><p>'+error+'</p></body></html>');
  }
  function redirect(res,to,extra={}){
    res.writeHead(303,{Location:to,"Cache-Control":"no-store",...extra});res.end();
  }
  async function handle(req,res,read,send){
    res.setHeader("X-Content-Type-Options","nosniff");
    res.setHeader("Referrer-Policy","same-origin");
    res.setHeader("X-Frame-Options","DENY");
    res.setHeader("Content-Security-Policy","default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; frame-src https://www.douyin.com https://douyin.com https://creator.douyin.com https://v.douyin.com https://www.xiaohongshu.com https://xiaohongshu.com https://creator.xiaohongshu.com https://xhslink.com; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
    const pathname=(req.url||"").split("?")[0];
    if(pathname==="/healthz"&&req.method==="GET"){send(res,200,{ok:true});return true;}
    if(req.headers.host!==origin.host){send(res,403,{error:"Host rejected"});return true;}
    if(req.method==="POST"&&req.headers.origin!==origin.origin){send(res,403,{error:"Origin rejected"});return true;}
    if(pathname==="/login"){
      if(req.method==="GET"){if(session(req))redirect(res,"/");else loginPage(res);return true;}
      if(req.method!=="POST"){send(res,405,{error:"Method rejected"});return true;}
      if(Date.now()-windowStart>15*60*1000){attempts=0;windowStart=Date.now();}
      if(attempts>=30){send(res,429,{error:"尝试次数过多，请稍后再试"});return true;}
      const body=new URLSearchParams((await read(req,4096)).toString("utf8"));
      const hash=crypto.createHash("sha256").update(body.get("password")||"").digest();
      if(!crypto.timingSafeEqual(hash,passwordHash)){attempts++;loginPage(res,"密码错误");return true;}
      const now=Date.now();
      for(const [k,v] of sessions)if(v<now)sessions.delete(k);
      if(sessions.size>=100){send(res,429,{error:"会话数量已达上限"});return true;}
      const id=crypto.randomBytes(32).toString("hex");sessions.set(id,now+ttl);
      redirect(res,"/",{"Set-Cookie":cookie+"="+id+"; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age="+ttl/1000});return true;
    }
    const id=session(req);
    if(!id){
      if(req.method==="GET"&&!pathname.startsWith("/api/"))redirect(res,"/login");
      else send(res,401,{error:"登录已过期，请重新登录"});
      return true;
    }
    if(pathname==="/api/logout"&&req.method==="POST"){
      if(req.headers["x-studio-token"]!==token){send(res,403,{error:"请求令牌无效"});return true;}
      sessions.delete(id);
      res.setHeader("Set-Cookie",cookie+"=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0");
      send(res,200,{ok:true});return true;
    }
    return false;
  }
  return {handle,read:()=>state,write,host:origin.host};
}
module.exports={createHosted};

// Read a bounded, unauthenticated public page from an approved platform.
const hosts={
  "抖音":["www.douyin.com","douyin.com","v.douyin.com","www.iesdouyin.com"],
  "小红书":["www.xiaohongshu.com","xiaohongshu.com","xhslink.com","www.xhslink.com"],
  "视频号":["channels.weixin.qq.com","weixin.qq.com","mp.weixin.qq.com"]
};
function checked(value,platform){
  let u;try{u=new URL(value);}catch(e){throw new Error("请输入完整的平台 HTTPS 主页链接。");}
  if(u.protocol!=="https:"||u.username||u.password||u.port||!hosts[platform]?.includes(u.hostname))
    throw new Error("链接须为所选平台的公开 HTTPS 地址。");
  return u;
}
function decode(s){
  const named={amp:"&",lt:"<",gt:">",quot:'"',apos:"'",nbsp:" "};
  return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi,(all,k)=>{
    if(k[0]!=="#")return named[k.toLowerCase()]||all;
    const n=k[1].toLowerCase()==="x"?parseInt(k.slice(2),16):parseInt(k.slice(1),10);
    return n>0&&n<=0x10ffff&&!(n>=0xd800&&n<=0xdfff)?String.fromCodePoint(n):all;
  });
}
async function readPublic(value,platform){
  let url=checked(value,platform);
  const signal=AbortSignal.timeout(25000);
  for(let i=0;i<5;i++){
    const response=await fetch(url,{redirect:"manual",signal,headers:{accept:"text/html,application/xhtml+xml","user-agent":"ContentStudioPublicReader/1.0"}});
    if([301,302,303,307,308].includes(response.status)){
      await response.body?.cancel();
      const location=response.headers.get("location");
      if(!location)throw new Error("平台跳转地址缺失。");
      url=checked(new URL(location,url).href,platform);continue;
    }
    if(!response.ok)throw new Error("平台返回 HTTP "+response.status+"，可能需要登录或限制访问。");
    if(!/text\/html|application\/xhtml\+xml/i.test(response.headers.get("content-type")||""))
      throw new Error("平台未返回可读取的网页。");
    const reader=response.body.getReader(),chunks=[];let size=0;
    while(size<1500000){
      const {done,value}=await reader.read();if(done)break;
      const part=Buffer.from(value).subarray(0,1500000-size);chunks.push(part);size+=part.length;
    }
    await reader.cancel().catch(()=>{});
    const html=Buffer.concat(chunks).toString("utf8"),parts=[];
    const title=html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
    if(title)parts.push("网页标题："+decode(title[1].replace(/<[^>]*>/g," ")));
    for(const tag of html.match(/<meta\b[^>]*>/gi)||[]){
      const attrs={};for(const m of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g))
        attrs[m[1].toLowerCase()]=decode(m[2]??m[3]??m[4]);
      const key=attrs.property||attrs.name||"";
      if(/^(description|og:(title|description|type)|twitter:(title|description))$/i.test(key)&&attrs.content)
        parts.push(key+"："+attrs.content.slice(0,4000));
    }
    for(const m of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)){
      try{parts.push("结构化公开数据："+JSON.stringify(JSON.parse(m[1])).slice(0,12000));}catch(e){}
    }
    const visible=decode(html.replace(/<(script|style|noscript|svg)\b[^>]*>[\s\S]*?<\/\1>/gi," ")
      .replace(/<!--[\s\S]*?-->/g," ").replace(/<[^>]*>/g," ")).replace(/\s+/g," ").trim();
    if(visible)parts.push("页面可见文本："+visible.slice(0,18000));
    const text=parts.join("\n").slice(0,35000);
    if(!text.trim())throw new Error("页面未提供可读取的公开文本。");
    return {url:url.href,text};
  }
  throw new Error("平台跳转次数过多。");
}
module.exports={checked,readPublic};

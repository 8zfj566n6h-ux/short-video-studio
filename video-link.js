// Public video links are processed locally; only the extracted evidence is sent to the selected model.
const fs=require("node:fs");
const path=require("node:path");
const {spawn}=require("node:child_process");
const cache=path.resolve(process.env.STUDIO_VIDEO_CACHE||path.join(__dirname,".video-cache"));
const hosts=["douyin.com","iesdouyin.com","xiaohongshu.com","xhslink.com","bilibili.com","b23.tv","youtube.com","youtu.be"];
function validateLink(value){
  let u;try{u=new URL(value);}catch(e){throw new Error("请输入完整的视频链接。");}
  if(u.protocol!=="https:"||u.username||u.password||u.port||!hosts.some(h=>u.hostname===h||u.hostname.endsWith("."+h)))
    throw new Error("目前支持抖音、小红书、哔哩哔哩和 YouTube 的公开 HTTPS 链接。");
  return u.href;
}
function run(exe,args,{limit=1024*1024,timeout=180000}={}){
  return new Promise((resolve,reject)=>{
    const child=spawn(exe,args,{windowsHide:true,stdio:["ignore","pipe","pipe"]});
    const out=[],err=[];let size=0,errSize=0,done=false;
    const finish=(e,v)=>{if(done)return;done=true;clearTimeout(timer);e?reject(e):resolve(v);};
    const stop=msg=>{child.kill();finish(new Error(msg));};
    const timer=setTimeout(()=>stop("视频处理超时，请换一个较短的公开视频。"),timeout);
    child.on("error",()=>finish(new Error("视频工具无法启动，请重新安装项目依赖。")));
    child.stdout.on("data",b=>{size+=b.length;if(size>limit)return stop("视频处理结果过大。");out.push(b);});
    child.stderr.on("data",b=>{if(errSize<65536){err.push(b);errSize+=b.length;}});
    child.on("close",code=>{
      const stderr=Buffer.concat(err).toString("utf8");
      if(code!==0){
        const msg=/sign in|login|cookies|forbidden|403|private|members.only|登录/i.test(stderr)
          ?"平台要求登录或限制访问，无法读取此链接。"
          :/unsupported url|no suitable|not supported|unsupported/i.test(stderr)
          ?"该平台或链接形式暂不支持解析。"
          :"无法读取或处理视频，请检查链接是否公开、网络是否可用。";
        return finish(new Error(msg));
      }
      finish(null,Buffer.concat(out));
    });
  });
}
let speech,caption;
function localModels(env){
  env.localModelPath=path.join(cache,"models")+path.sep;
  env.allowRemoteModels=false;
}
async function getSpeech(){
  if(!speech)speech=(async()=>{
    const {pipeline,env}=await import("@huggingface/transformers");
    localModels(env);
    return pipeline("automatic-speech-recognition","Xenova/whisper-base",{dtype:"q8",local_files_only:true});
  })().catch(e=>{speech=null;throw e;});
  return speech;
}
async function getCaption(){
  if(!caption)caption=(async()=>{
    const {pipeline,env}=await import("@huggingface/transformers");
    localModels(env);
    return pipeline("image-to-text","Xenova/vit-gpt2-image-captioning",{dtype:"q8",local_files_only:true});
  })().catch(e=>{caption=null;throw e;});
  return caption;
}
async function prepare(value,vision,progress){
  const url=validateLink(value);
  const platform=process.platform==="win32"?"windows-x64":"linux-"+process.arch;
  const ytdlp=process.env.STUDIO_YTDLP||path.join(__dirname,"node_modules","@involvex","yt-dlp-binary-"+platform,process.platform==="win32"?"yt-dlp.exe":"yt-dlp");
  const ffmpeg=process.env.STUDIO_FFMPEG||(process.platform==="win32"?path.join(__dirname,"node_modules","@ffmpeg-installer","win32-x64","ffmpeg.exe"):"/usr/bin/ffmpeg");
  if(!fs.existsSync(ytdlp)||!ffmpeg||!fs.existsSync(ffmpeg))throw new Error("视频工具尚未安装完整，请在项目目录运行 npm install 后重启工作台。");
  if(!fs.existsSync(path.join(cache,"models","Xenova","whisper-base","onnx","encoder_model_quantized.onnx")))
    throw new Error("本地语音模型尚未就绪，请运行 setup-video-models.ps1。");
  const jobs=path.join(cache,"jobs");fs.mkdirSync(jobs,{recursive:true});
  const dir=fs.mkdtempSync(path.join(jobs,"video-"));
  try{
    progress("正在读取公开视频…");
    const meta=await run(ytdlp,["--ignore-config","--no-playlist","--no-progress","--no-warnings","--no-cache-dir",
      "--use-extractors","(?i)^(douyin|xiaohongshu|bilibili|youtube)",
      "--match-filter","duration <=? 600","--max-filesize","120M",
      "--ffmpeg-location",ffmpeg,"-f","bv*[height<=720]+ba/b[height<=720]/best",
      "-o",path.join(dir,"clip.%(ext)s"),"--no-simulate","--print","after_move:%(title)j",
      "--print","after_move:%(duration)s","--",url],{timeout:300000});
    const lines=meta.toString("utf8").trim().split(/\r?\n/);
    let title="视频拆解";try{title=JSON.parse(lines[0])||title;}catch(e){}
    const duration=Number(lines[1]);
    const files=fs.readdirSync(dir).filter(f=>/^clip\.(mp4|webm|mkv|flv|mov|ts|m4v)$/i.test(f));
    if(!files.length||!Number.isFinite(duration)||duration<=0||duration>600)throw new Error("没有取得可处理的视频，或视频超过 10 分钟。");
    const video=path.join(dir,files[0]);
    if(fs.statSync(video).size>150*1024*1024)throw new Error("视频文件过大，请使用较短的视频。");
    progress("正在提取音频并在本地转写…");
    let pcm=Buffer.alloc(0);
    try{pcm=await run(ffmpeg,["-v","error","-i",video,"-vn","-ac","1","-ar","16000","-f","s16le","pipe:1"],{limit:19200000});}
    catch(e){/* Silent videos can still be analyzed using frames. */}
    const audio=new Float32Array(Math.floor(pcm.length/2));
    for(let i=0;i<audio.length;i++)audio[i]=pcm.readInt16LE(i*2)/32768;
    let transcript="";
    if(audio.length)try{
      const asr=await getSpeech();
      const result=await asr(audio,{chunk_length_s:30,stride_length_s:5,return_timestamps:true,task:"transcribe"});
      transcript=(result.chunks||[]).map(c=>"["+Number(c.timestamp?.[0]||0).toFixed(1)+"s] "+c.text).join("\n")||result.text;
    }catch(e){throw new Error("本地语音模型加载失败，请运行 setup-video-models.ps1 后重试。");}
    progress("正在提取视频画面…");
    const frames=[];
    for(let i=0;i<6;i++){
      const t=duration*(i+0.25)/6;
      try{
        const jpeg=await run(ffmpeg,["-v","error","-ss",t.toFixed(2),"-i",video,"-frames:v","1",
          "-vf","scale=640:640:force_original_aspect_ratio=decrease","-f","image2pipe","-vcodec","mjpeg","pipe:1"],{limit:1000000});
        if(jpeg.length)frames.push({time:t.toFixed(1)+"s",data:"data:image/jpeg;base64,"+jpeg.toString("base64")});
      }catch(e){}
    }
    let visual="";
    if(!vision&&frames.length){
      progress("正在本地识别画面…");
      try{
        const {RawImage}=await import("@huggingface/transformers");
        const describe=await getCaption(),notes=[];
        for(const f of frames){
          const image=await RawImage.fromURL(f.data);
          const result=await describe(image,{max_new_tokens:40});
          notes.push(f.time+" "+(Array.isArray(result)?result[0]?.generated_text:result?.generated_text||""));
        }
        visual="本地图像模型对抽帧的描述（可能有误）：\n"+notes.join("\n");
      }catch(e){visual="画面抽帧成功，但本地图像描述不可用；画面功能需人工核实。";}
    }
    return {title:String(title).slice(0,300),transcript:String(transcript||"").slice(0,100000),frames:vision?frames:[],visual};
  }finally{
    if(path.dirname(path.resolve(dir))===path.resolve(jobs)&&path.basename(dir).startsWith("video-"))
      fs.rmSync(dir,{recursive:true,force:true});
  }
}
module.exports={validateLink,prepare};

// Download model files to the persistent video cache on Linux or Windows.
const fs=require("node:fs");
const path=require("node:path");
const crypto=require("node:crypto");
const {Readable}=require("node:stream");
const {pipeline}=require("node:stream/promises");
const root=path.resolve(process.env.STUDIO_VIDEO_CACHE||path.join(__dirname,".video-cache"),"models");
async function hash(file){
  const h=crypto.createHash("sha256");
  for await(const chunk of fs.createReadStream(file))h.update(chunk);
  return h.digest("hex");
}
async function main(){
  for(const repo of ["Xenova/whisper-base","Xenova/vit-gpt2-image-captioning"]){
    const response=await fetch("https://huggingface.co/api/models/"+repo+"?blobs=true",{signal:AbortSignal.timeout(60000)});
    if(!response.ok)throw new Error("Model metadata unavailable: "+repo);
    const meta=await response.json();
    if(!/^[a-f0-9]{40}$/i.test(meta.sha||""))throw new Error("Invalid model revision");
    const files=(meta.siblings||[]).filter(x=>/^[a-zA-Z0-9_-]+\.json$/.test(x.rfilename)||
      /^onnx\/(encoder_model|decoder_model_merged)_quantized\.onnx$/.test(x.rfilename));
    if(!files.length)throw new Error("No model files: "+repo);
    for(const item of files){
      const file=path.join(root,repo,item.rfilename),sha=item.lfs?.sha256;
      fs.mkdirSync(path.dirname(file),{recursive:true});
      if(fs.existsSync(file)&&(!item.size||fs.statSync(file).size===item.size)&&(!sha||await hash(file)===sha))continue;
      const part=file+".part";
      console.log("Downloading "+repo+"/"+item.rfilename);
      const r=await fetch("https://huggingface.co/"+repo+"/resolve/"+meta.sha+"/"+item.rfilename,{signal:AbortSignal.timeout(900000)});
      if(!r.ok||!r.body)throw new Error("Download failed: "+item.rfilename);
      await pipeline(Readable.fromWeb(r.body),fs.createWriteStream(part));
      if((item.size&&fs.statSync(part).size!==item.size)||(sha&&await hash(part)!==sha))throw new Error("Integrity check failed: "+item.rfilename);
      fs.renameSync(part,file);
    }
  }
  console.log("Video models are ready.");
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});

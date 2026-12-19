// Publish only browser assets. Never copy environment files or server data.
const fs=require("node:fs");
const path=require("node:path");
const out=path.join(__dirname,"_site");
const files=["index.html","style.css","workbench.css","sheet.css","hosted.css","theme.css","theme.js","site-mode.js","bootstrap.js",
  "seed.js","app.js","workflow.js","navigation.js","platform-browser.js","analysis-schema.js","sheet.js"];
fs.mkdirSync(out,{recursive:true});
for(const name of files)fs.copyFileSync(path.join(__dirname,name),path.join(out,name));
fs.writeFileSync(path.join(out,"site-mode.js"),"window.STUDIO_STATIC_SITE=true;\n");
fs.writeFileSync(path.join(out,".nojekyll"),"");
console.log("Pages site generated in _site/");

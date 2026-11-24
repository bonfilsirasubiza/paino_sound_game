import fs from "fs";
import { decodePNG } from "./visual_check.mjs";
const img = decodePNG(fs.readFileSync("screenshots/current-430.png"));
const px=(x,y)=>{const i=(y*img.w+x)*4;return [img.rgba[i],img.rgba[i+1],img.rgba[i+2]];};
for(let y=20;y<=40;y++){const runs=[];let s=null;for(let x=10;x<160;x++){const [r,g,b]=px(x,y);const w=r>195&&g>195&&b>195;if(w&&s===null)s=x;if(!w&&s!==null){runs.push(s+"-"+x-1);s=null;}}if(s!==null)runs.push(s+"-159");console.log(y, runs.join(","));}
console.log("samples", [22,24,26,29,33,36,38].map(y=>[y, [25,35,45,55,65,75,85,95].map(x=>px(x,y).join(",")).join(" | ")]));

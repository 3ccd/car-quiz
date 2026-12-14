import { readFile, unlink, mkdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { setTimeout as pause } from "node:timers/promises";
const original = JSON.parse(await readFile("public/cars.json","utf8"));
const substitutes = [
  ["249","yaris","ヤリス"], ["055","crown","クラウン"], ["241","chr","C-HR"],
  ["247","raize","ライズ"], ["152","prado","ランドクルーザープラド"],
  ["086","supra","スープラ"], ["229","86","86"], ["032","camry","カムリ"],
  ["133","markx","マークX"], ["006","aristo","アリスト"], ["093","celsior","セルシオ"],
  ["014","wish","ウィッシュ"], ["208","sai","SAI"]
].map(([series,slug,model])=>({id:"toyota/"+slug,maker:"トヨタ",model,series,credit:"カーセンサー"}));
const cars = original.filter(c=>!["lexus_gs_hybrid","ls_hybrid","mirage_sedan","townace","estima_emina"].includes(c.id.split("/").pop()));
cars.push(...substitutes.splice(0,5));
const out = "public/listings";
await mkdir(out,{recursive:true});
const saved=await readFile(out+"/deck.json","utf8").catch(()=>null);
if(saved) {
  const deck=JSON.parse(saved);
  if(deck.length!==300 || new Set(deck.map(c=>c.id)).size!==200 || new Set(deck.map(c=>c.imageUrl)).size!==300) throw Error("Invalid deck");
  for(const car of deck) for(const url of [car.imageUrl,car.detail?.imageUrl].filter(Boolean)) {
    if(!/^\/listings\/[a-f0-9]{64}\.jpg$/.test(url)) throw Error("Unexpected photo path");
    const bytes=await readFile("public"+url);
    if(!url.includes(createHash("sha256").update(bytes).digest("hex"))) throw Error("Damaged photo: "+url);
  }
  console.log("Verified 300 archived listings. No external requests needed.");
  if (process.argv.includes("--details")) await addDetails(deck);
  process.exit(0);
}
const files = new Set();
const used = new Set();
const bank = [];
async function download(url) {
  const response = await fetch(url,{signal:AbortSignal.timeout(8500)});
  if (!response.ok) throw Error(String(response.status));
  return response;
}
async function collect(car) {
  const [,brand,series] = car.series ? [null,"TO",car.series] : car.imageUrl.match(/cat\/([A-Z]{2})\/S(\d+)\//);
  const url = `https://www.carsensor.net/usedcar/b${brand}/s${series}/index.html`;
  const html = await (await download(url)).text();
  const photos = [];
  for (const [,id,body] of html.matchAll(/<a\b[^>]*href=["'][^"']*\/usedcar\/detail\/(AU\d+)\/[^"']*["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    const path = body.match(/\/\/ccsrpcma\.carsensor\.net\/CSphoto\/bkkn\/\d+\/\d+\/\w+\/\w+L\.JPG/i)?.[0];
    if (!path || used.has(id)) continue;
    used.add(id);
    try {
      const bytes = Buffer.from(await (await download("https:"+path)).arrayBuffer());
      if (bytes.length < 4096 || bytes.readUInt16BE(0)!==0xffd8) continue;
      const file = createHash("sha256").update(bytes).digest("hex")+".jpg";
      if (files.has(file)) continue;
      files.add(file);
      await writeFile(out+"/"+file,bytes);
      photos.push({...car,imageUrl:"/listings/"+file,sourceUrl:`https://www.carsensor.net/usedcar/detail/${id}/index.html`});
      if (photos.length === 2) break;
    } catch { continue; }
  }
  if (photos.length) bank.push(photos); else console.warn("No photos",car.id);
}
for (let pass=0; pass<2; pass++) {
  const queue = cars.filter(car=>!bank.some(([c])=>c.id===car.id));
  if (pass && !bank.length) break;
  await Promise.all(Array.from({length:4},async()=>{
    while(queue.length) {
      if (!bank.length && queue.length < 180 && !pass) break;
      const car=queue.shift();
      try { await collect(car); } catch(e) { console.warn(car.id,e.message); }
      await pause(350);
    }
  }));
}
for (const reserve of substitutes) {
  if (bank.length >= 200) break;
  try { await collect(reserve); } catch { continue; }
}
const deck = bank.map(row=>row[0]);
const extra = bank.map(row=>row[1]).filter(Boolean);
for (let i=extra.length-1;i>0;i--) {
  const j=Math.floor(Math.random()*(i+1));
  [extra[i],extra[j]]=[extra[j],extra[i]];
}
deck.push(...extra.slice(0,300-deck.length));
console.log("Carsensor listings",bank.length,"models",deck.length,"photos");
if (bank.length!==200 || deck.length!==300) throw Error("Incomplete Carsensor deck: check inventory and listing markup before publishing");
const active=new Set(deck.flatMap(c=>[c.imageUrl,c.detail?.imageUrl]));
for(const file of files) if(!active.has("/listings/"+file)) await unlink(out+"/"+file);
await writeFile(out+"/deck.json",JSON.stringify(deck,null,2));

await addDetails(deck);

async function addDetails(deck) {
  const queue = deck.filter((c,i)=>i%2===0 && !c.detail);
  const parts = ["interior","taillight","mirror","headlight","pillar"];
  const counts = Object.fromEntries(parts.map(p=>[p,0]));
  await Promise.all(Array.from({length:3},async()=>{
    while(queue.length) {
      const row=queue.shift();
      try {
        const html=await (await download(row.sourceUrl)).text();
        const options=[];
        for(const [tag,url] of html.matchAll(/<a\b[^>]*data-photo=['"](https:\/\/ccsrpcml\.carsensor\.net\/CSphoto\/ml\/\d+\/\d+\/\w+\/\w+\.jpg)['"][^>]*>/gi)) {
          const label=tag.match(/data-categoryname=['"]([^'"]*)['"]/)?.[1] ?? "";
          const caption=tag.match(/data-caption=['"]([^'"]*)['"]/)?.[1] ?? "";
          let part, x=0.5,y=0.5;
          if (/インパネ全体|ダッシュボード|コックピット/.test(label+caption)) part="interior";
          else if (/テールランプ|テールライト/.test(label+caption)) part="taillight";
          else if (/^(左斜後|右斜後|後)$/.test(label)) {part="taillight";x=label==="右斜後"?0.68:0.32;}
          else if (label==="ミラー") part="mirror";
          else if (/ヘッドライト|ヘッドランプ/.test(label)) part="headlight";
          else if (/^[左右]$/.test(label)) {part="pillar";y=0.37;}
          if (part) options.push({url,part,x,y});
        }
        options.sort((a,b)=>counts[a.part]-counts[b.part]);
        for(const {url,part,x,y} of options.slice(0,3)) {
          const bytes=Buffer.from(await (await download(url)).arrayBuffer());
          if(bytes.length<4096 || bytes.readUInt16BE(0)!==0xffd8) continue;
          const file=createHash("sha256").update(bytes).digest("hex")+".jpg";
          await writeFile(out+"/"+file,bytes);
          row.detail={part,x,y,imageUrl:"/listings/"+file};
          counts[part]++;
          break;
        }
      } catch { /* Keep the archived exterior view. */ }
      await pause(350);
    }
  }));
  console.log("Saved details",counts);
  await writeFile(out+"/deck.json",JSON.stringify(deck,null,2));
}

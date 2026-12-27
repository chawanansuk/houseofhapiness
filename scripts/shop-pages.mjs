// Keep product text, prices and share anchors in sync across the shop URLs.
import fs from "node:fs";
import path from "node:path";
import {JSDOM} from "jsdom";
const editions = [
  ["zh","zh-Hans","zh_CN","曼谷伴手礼 · 比较15款泰国鼻通的香气和价格，按预算或人数搭配礼物。"],
  ["ja","ja","ja_JP","バンコクのおみやげに。タイのヤードム15種類の香りと価格を比較し、予算や人数に合わせて選べます。"],
  ["tw","zh-Hant","zh_TW","曼谷伴手禮，依香氣、價格比較15款泰國鼻通，按預算與人數搭配禮物。"],
  ["ko","ko","ko_KR","방콕 기념품으로 태국 야돔 15종의 향과 가격을 비교하고 예산과 인원에 맞춰 선물을 골라보세요."],
  ["vi","vi","vi_VN","So sánh mùi hương và giá 15 loại ống hít Thái Lan. Chọn quà Bangkok theo ngân sách và số người nhận."]
];
export const shopLinks = (site,file) => file === "services.html" ? editions.map(([folder,lang])=>[lang,site+"/"+folder+"/"+file]) : [];
export function schema(doc,base) {
  const items=Array.from(doc.querySelectorAll(".gift"),(card,i)=>{
    const name=card.querySelector("h3").textContent+" · "+card.querySelector("p").textContent;
    return {"@type":"ListItem",position:i+1,name,url:base+"#gift-"+(i+1)};
  });
  return JSON.stringify({"@context":"https://schema.org","@type":"ItemList",name:doc.title,numberOfItems:items.length,itemListElement:items});
}
export function buildShops(html,root,site,check,stale) {
  const raw=fs.readFileSync(path.join(root,"assets/shop-languages.js"),"utf8");
  const {texts,menu}=JSON.parse(raw.slice(raw.indexOf("=")+1).trim().replace(/;$/,""));
  editions.forEach(([code,lang,region,desc],i)=>{
    const doc=new JSDOM(html).window.document;
    const base=site+"/"+code+"/services.html";
    doc.documentElement.lang=lang;
    doc.body.dataset.locale=code;
    for (const el of doc.querySelectorAll("[data-th][data-en]")) {
      const value=texts[el.dataset.en]?.[i];
      if(!value) throw Error("Missing "+code+" translation for "+el.dataset.en);
      el.textContent=value;
    }
    doc.title=doc.querySelector("h1").textContent+" | SONGWAT HERB · Bangkok";
    doc.querySelector('link[rel="canonical"]').href=base;
    doc.querySelector('meta[name="description"]').content=desc;
    for(const [key,value] of Object.entries({title:doc.title,description:desc,url:base,locale:region})) doc.querySelector('meta[property="og:'+key+'"]').content=value;
    doc.querySelectorAll(".navlinks a").forEach((a,k)=>a.textContent=menu[k?"bk.back":"nav.guides"][i]);
    doc.querySelectorAll(".lang-toggle a").forEach(a=>{a.removeAttribute("aria-current");a.classList.remove("active")});
    doc.querySelector('script[type="application/ld+json"]').textContent=schema(doc,base);
    const out="<!DOCTYPE html>\n"+doc.documentElement.outerHTML+"\n";
    const dest=path.join(root,code,"services.html");
    if(!fs.existsSync(dest)||fs.readFileSync(dest,"utf8")!==out){
      stale.push(code+"/services.html");
      if(!check){fs.mkdirSync(path.dirname(dest),{recursive:true});fs.writeFileSync(dest,out)}
    }
  });
}

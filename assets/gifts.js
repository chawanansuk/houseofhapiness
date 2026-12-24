(() => {
  const gifts = [...document.querySelectorAll(".gift")];
  const bag = document.querySelector("#bag");
  const review = document.querySelector("#review");
  const lines = document.querySelector("#lines");
  const key = "hoh-gifts-v1";
  let saved;
  try { saved = JSON.parse(sessionStorage.getItem(key)); } catch {}
  const qty = gifts.map((_, i) => Number.isInteger(saved?.[i]) && saved[i] >= 0 && saved[i] <= 99 ? saved[i] : 0);
  let reviewing = false;

  const finder = document.querySelector(".finder");
  const query = finder.querySelector("#query");
  const scent = finder.querySelector("#scent");
  const budget = finder.querySelector("#budget");
  const reset = finder.querySelector("#resetFilters");
  const requested = new URLSearchParams(location.search).get("lang");
  const lang = ["zh","ja","th","en"].includes(requested) ? requested : getLang();
  const say = (th,en,zh,ja) => ({th,en,zh,ja})[lang] ?? en;
  const texts = {
  "Thai Inhalers": [
    "泰国鼻通",
    "タイのヤードム"
  ],
  "Take a little of Bangkok home. Choose a jar of ya dom for yourself or a pack of six to share.": [
    "把曼谷的香气带回家。挑一罐留给自己，或选六支装与亲友分享。",
    "バンコクの香りをおみやげに。自分用には小瓶を、みんなに配るなら6本パックをどうぞ。"
  ],
  "Single jars": [
    "单罐",
    "小瓶"
  ],
  "6-packs": [
    "六支装",
    "6本入り"
  ],
  "Which scent should I choose?": [
    "哪种香气适合我？",
    "どの香りが好み？"
  ],
  "For gentle mint, try Peppermint Field Original. For stronger eucalyptus, choose Black.": [
    "喜欢柔和薄荷味可选 Peppermint Field 原味，偏爱浓郁桉树香则选黑款。",
    "穏やかなミントなら Peppermint Field のオリジナル、強めのユーカリならブラックがおすすめです。"
  ],
  "For a floral scent, try Green Seven Lavender. For citrus, pick Peppermint Field Orange.": [
    "花香可选 Green Seven 薰衣草，果香可选 Peppermint Field 甜橙。",
    "花の香りなら Green Seven のラベンダー、柑橘系なら Peppermint Field のオレンジを。"
  ],
  "For a hint of spice, look for Hanuman’s yellow label with its cardamom scent.": [
    "喜欢香料气息？试试黄标 Hanuman 的豆蔻香。",
    "スパイスが好きな方には、カルダモンが香る黄色いラベルの Hanuman を。"
  ],
  "Search products": [
    "搜索商品",
    "商品検索"
  ],
  "Scent": [
    "香气",
    "香り"
  ],
  "All scents": [
    "全部香气",
    "すべての香り"
  ],
  "Herbal": [
    "草本",
    "ハーブ"
  ],
  "Mint": [
    "薄荷",
    "ミント"
  ],
  "Eucalyptus": [
    "桉树",
    "ユーカリ"
  ],
  "Borneol": [
    "冰片",
    "竜脳"
  ],
  "Lavender": [
    "薰衣草",
    "ラベンダー"
  ],
  "Orange": [
    "甜橙",
    "オレンジ"
  ],
  "Jar or pack price": [
    "每罐或每板价格",
    "小瓶・パックの価格"
  ],
  "Any price": [
    "全部价格",
    "すべての価格"
  ],
  "Up to ฿40": [
    "฿40 以内",
    "฿40 以下"
  ],
  "Up to ฿50": [
    "฿50 以内",
    "฿50 以下"
  ],
  "Up to ฿100": [
    "฿100 以内",
    "฿100 以下"
  ],
  "Up to ฿120": [
    "฿120 以内",
    "฿120 以下"
  ],
  "Up to ฿150": [
    "฿150 以内",
    "฿150 以下"
  ],
  "Clear filters": [
    "清除筛选",
    "条件をクリア"
  ],
  "Individual jars": [
    "单罐装",
    "小瓶タイプ"
  ],
  "7 varieties · Price per jar": [
    "7 款 · 每罐价格",
    "7 種類 · 1瓶の価格"
  ],
  "Hong Thai": [
    "Hong Thai",
    "Hong Thai"
  ],
  "Herbal blend · Formula 1": [
    "草本配方 1 号",
    "ハーブブレンド 1番"
  ],
  "Menthol, camphor and borneol give this lime-green jar its cool herbal scent.": [
    "青绿色小罐，薄荷醇、樟脑和冰片交织出清凉草本香。",
    "黄緑の小瓶にメントール、樟脳、竜脳が香る爽やかなハーブブレンド。"
  ],
  "Hanuman": [
    "Hanuman",
    "Hanuman"
  ],
  "Herbal inhaler": [
    "草本鼻通",
    "ハーブタイプ"
  ],
  "Cardamom adds a warm, spicy note to this herbal blend. Look for the yellow Hanuman label.": [
    "认准黄色标签，豆蔻为草本香增添温暖的辛香。",
    "黄色のラベルが目印。カルダモンが温かみのあるスパイシーな香りを添えます。"
  ],
  "Liquid borneol": [
    "液体冰片",
    "液体タイプの竜脳"
  ],
  "A cool, camphor-like scent in a blue jar. This is Hanuman’s liquid formula.": [
    "蓝色小罐，液体配方带有类似樟脑的清凉香气。",
    "青い小瓶の液体タイプ。樟脳を思わせる清涼感のある香りです。"
  ],
  "Green Seven": [
    "Green Seven",
    "Green Seven"
  ],
  "Aroma herbs": [
    "芳香草本",
    "アロマハーブ"
  ],
  "The green lid marks the classic herbal scent. For a floral alternative, try the purple jar.": [
    "绿盖是经典草本香，喜欢花香可选紫盖。",
    "緑のふたは定番のハーブ。花の香りが好きな方は紫の小瓶をどうぞ。"
  ],
  "Lavender gives this purple jar a soft floral scent. Pick it for someone who loves flowers.": [
    "紫色小罐，柔和的薰衣草香，适合喜欢花香的朋友。",
    "紫の小瓶にやさしいラベンダーの香り。花が好きな方へのおみやげに。"
  ],
  "Pastel X8": [
    "Pastel X8",
    "Pastel X8"
  ],
  "A bright yellow, capsule-shaped jar that fits in a small bag. Each jar holds 1.7 g.": [
    "亮黄色胶囊形小罐，方便放进小包，每罐 1.7 克。",
    "鮮やかな黄色のカプセル型。小さなバッグに収まる1瓶1.7gのタイプです。"
  ],
  "Tan Jai": [
    "Tan Jai",
    "Tan Jai"
  ],
  "A fresh eucalyptus scent in a pink jar with two inhaler tips under a clear cap.": [
    "粉色小罐，透明盖下有两个吸头，散发清新桉树香。",
    "透明なキャップの下に吸い口が2つあるピンクの小瓶。爽やかなユーカリの香り。"
  ],
  "How to order": [
    "如何订购",
    "ご注文方法"
  ],
  "Tap + to choose quantities. Review your list and message us on LINE or WhatsApp to confirm availability, price and pickup.": [
    "点按 + 选择数量，核对清单后通过 LINE 或 WhatsApp 确认库存、价格和取货时间。",
    "＋で数量を選び、内容をご確認ください。LINE または WhatsApp で在庫・価格・受取時間をご確認いただけます。"
  ],
  "Packs of 6": [
    "整板六支装",
    "6本パック"
  ],
  "8 varieties · Price per pack": [
    "8 款 · 每板价格",
    "8 種類 · 1パックの価格"
  ],
  "6 PCS / PACK": [
    "每板6支",
    "6本入り"
  ],
  "Other view": [
    "另一面",
    "別の写真"
  ],
  "Golden Cup": [
    "Golden Cup 金杯",
    "Golden Cup"
  ],
  "Blue": [
    "蓝色款",
    "ブルー"
  ],
  "Six slim blue inhalers with a classic herbal scent. Each tube holds 2.3 ml.": [
    "六支细长蓝色鼻通，经典草本香，每支 2.3 毫升。",
    "定番のハーブが香る青いスリムタイプ。1本2.3mL、6本入りです。"
  ],
  "≈ ฿16.67 per stick": [
    "约 ฿16.67 / 支",
    "1本 約฿16.67"
  ],
  "Poy-Sian": [
    "Poy-Sian",
    "Poy-Sian"
  ],
  "Mark II": [
    "Mark II",
    "マークII"
  ],
  "Menthol and eucalyptus in a two-ended tube. One end holds the inhaler, the other holds oil.": [
    "薄荷醇与桉树香，双头设计，一端为鼻通，另一端装有香油。",
    "メントールとユーカリの香り。片側が吸い口、反対側がオイル容器です。"
  ],
  "Peppermint Field": [
    "Peppermint Field",
    "Peppermint Field"
  ],
  "Black": [
    "黑款",
    "ブラック"
  ],
  "A stronger eucalyptus scent than the Original. Choose Black for a bolder, cooler aroma.": [
    "桉树香比原味更浓，适合偏爱清凉浓香的人。",
    "オリジナルよりもユーカリが強く香る、清涼感のあるタイプ。"
  ],
  "≈ ฿26.67 per stick": [
    "约 ฿26.67 / 支",
    "1本 約฿26.67"
  ],
  "Orange Oil Essence": [
    "甜橙精油",
    "オレンジオイル"
  ],
  "A bright orange oil scent for anyone who prefers citrus to a strong mint aroma.": [
    "明亮的甜橙香，适合偏爱柑橘而非浓薄荷味的人。",
    "強いミントよりも、みずみずしい柑橘の香りがお好きな方に。"
  ],
  "≈ ฿23.33 per stick": [
    "约 ฿23.33 / 支",
    "1本 約฿23.33"
  ],
  "Tiger Balm": [
    "Tiger Balm 虎标",
    "Tiger Balm"
  ],
  "Inhaler": [
    "鼻通",
    "スティック"
  ],
  "Tiger Balm’s herbal scent in a 2 ml tube with a separate oil compartment.": [
    "虎标草本香，每支 2 毫升，另有独立储油格。",
    "タイガーバームのハーブの香り。オイル容器付きで1本2mLです。"
  ],
  "฿20 per stick": [
    "฿20 / 支",
    "1本 ฿20"
  ],
  "Siangpure": [
    "Siangpure",
    "Siangpure"
  ],
  "Formula 2": [
    "2 号配方",
    "フォーミュラ2"
  ],
  "Menthol and eucalyptus oil give Formula 2 its crisp, cooling scent. Look for the red and white tube.": [
    "红白双色管，薄荷醇与桉树油带来清爽的香气。",
    "赤と白のスティック。メントールとユーカリオイルのすっきりした香りです。"
  ],
  "Aromatics Original": [
    "芳香系列原味",
    "アロマティクス オリジナル"
  ],
  "A gentler mint scent than Black. The floral wrappers come in a mix of colours.": [
    "薄荷味比黑款柔和，花纹包装有多种颜色。",
    "ブラックより穏やかなミントの香り。色とりどりの花柄パッケージです。"
  ],
  "Pastel": [
    "Pastel",
    "Pastel"
  ],
  "Pocket Original": [
    "口袋系列原味",
    "ポケット オリジナル"
  ],
  "The cap stays attached and opens with one hand. Six colours make it easy to give everyone their own tube.": [
    "连盖设计可单手打开，六种颜色方便分送亲友。",
    "片手で開けられ、キャップが本体から離れません。6色入りで配りやすいタイプです。"
  ],
  "฿25 per stick": [
    "฿25 / 支",
    "1本 ฿25"
  ],
  "Your selection": [
    "已选商品",
    "選んだ商品"
  ],
  "Send your message in the app and wait for our confirmation before pickup.": [
    "请在应用中发送消息，等住宿方确认后再取货。",
    "アプリでメッセージを送信し、宿泊施設からの確認をお待ちください。"
  ],
  "Copy order": [
    "复制订单",
    "注文内容をコピー"
  ]
};
  const menu = {
    "nav.guides":["旅行指南","旅のガイド"], "bk.back":["← 返回首页","← ホームへ"],
    "nav.rooms":["客房","客室"],"nav.reviews":["评价","口コミ"],"nav.gallery":["照片","写真"],
    "nav.services":["伴手礼","おみやげ"],"nav.location":["位置","アクセス"],"nav.faq":["常见问题","よくある質問"],"nav.book":["预订","予約"],
    "lf.title":["在电脑上使用 LINE","パソコンでの LINE の使い方"],"lf.lead":["用手机扫描二维码，添加好友后发送消息。","スマホでQRコードを読み取り、友だちに追加してメッセージを送信してください。"],
    "lf.qr":["扫码添加好友","QRコードで友だち追加"],"lf.idlabel":["或搜索 LINE ID","LINE IDで検索"],"lf.copyid":["复制 ID","IDをコピー"],
    "lf.msglabel":["您的消息","メッセージ"],"lf.copymsg":["复制消息","文章をコピー"],"lf.copied":["已复制","コピーしました"],
    "lf.altlabel":["其他联系方式","その他の連絡先"],"lf.wa":["通过 WhatsApp 发送","WhatsApp で送信"],"lf.mail":["发送邮件","メールを送信"],
    "lf.open":["打开 LINE","LINE を開く"],"lf.mailsub":["网站咨询","サイトからのお問い合わせ"],"lf.close":["关闭","閉じる"]
  };
  // Limit translations to this document. The shared site still uses th/en.
  if (lang === "zh" || lang === "ja") {
    for (const [key, pair] of Object.entries(menu)) {
      if (I18N[key]) I18N[key][getLang()] = pair[lang === "zh" ? 0 : 1];
    }
  }
  document.querySelectorAll("[data-en][data-th]").forEach(el => {
    const pair = texts[el.dataset.en];
    if (pair) [el.dataset.zh,el.dataset.ja] = pair;
  });
  document.addEventListener("DOMContentLoaded", () => {
    document.documentElement.lang = lang === "zh" ? "zh-Hans" : lang;
    document.title = document.querySelector(".intro h1").textContent + " | SONGWAT HERB · House of Happiness";
    const select = document.createElement("select");
    select.setAttribute("aria-label",say("ภาษา","Language","语言","言語"));
    for (const [code,label] of Object.entries({th:"ไทย",en:"English",zh:"简体中文",ja:"日本語"})) {
      select.add(new Option(label,code,false,code === lang));
    }
    select.onchange = () => {
      const next = select.value;
      const url = new URL(location.href);
      url.pathname = next === "en" ? "/en/services.html" : "/services.html";
      url.searchParams.set("lang",next);
      if (["th","en"].includes(next)) {
        try { localStorage.setItem("hoh-lang",next); } catch {}
      }
      location.assign(url);
    };
    document.querySelector(".lang-toggle").replaceChildren(select);
    document.querySelector(".menu-btn")?.setAttribute("aria-label",say("เมนู","Menu","菜单","メニュー"));
    document.querySelector(".to-top")?.setAttribute("aria-label",say("กลับด้านบน","Back to top","回到顶部","ページ上部へ"));
    const home = document.querySelector('.mobile-menu [data-i18n="nav.services"]');
    if (home) home.href = location.pathname + location.search;
  });

  const normal = text => text.toLowerCase().replace(/[\s.·’'\-]+/g, "");
  const searchIndex = gifts.map(card => ["th","en","zh","ja"].map(lang =>
    normal(["h3","p"].map(sel => card.querySelector(sel).dataset[lang]).join(" "))));
  const groups = [...document.querySelectorAll(".shelf")].map(title => ({
    title, grid: title.nextElementSibling, jump: document.querySelector('.jump a[href="#'+title.id+'"]')
  }));
  function filter() {
    const term = normal(query.value);
    const active = !!(term || scent.value || budget.value);
    const words = query.value.trim().split(/\s+/).map(normal);
    gifts.forEach((card,i) => {
      card.hidden = !(words.every(word => searchIndex[i].some(text => text.includes(word))) &&
        (!scent.value || card.dataset.scent.split(" ").includes(scent.value)) &&
        (!budget.value || Number(card.dataset.price) <= Number(budget.value)));
    });
    const hits = gifts.filter(card => !card.hidden).length;
    finder.querySelector("#matches").textContent = hits ?
      say("พบ " + hits + " จาก " + gifts.length + " รุ่น", hits + " of " + gifts.length + " products", "共 " + gifts.length + " 款，找到 " + hits + " 款", "全" + gifts.length + "種類中" + hits + "件") :
      say("ไม่พบสินค้า ลองเปลี่ยนคำค้นหรือล้างตัวกรอง", "No matches. Try another search or clear filters.", "未找到商品，请换个词或清除筛选。", "該当なし。条件を変更してください。");
    reset.disabled = !active;
    document.querySelector(".note").hidden = active;
    groups.forEach(({title,grid,jump}) => {
      const count = grid.querySelectorAll(".gift:not([hidden])").length;
      title.hidden = grid.hidden = jump.hidden = !count;
      const label = title.querySelector("span");
      label.textContent = label.dataset[lang].replace(/^\d+/, count).replace("1 varieties","1 variety");
      const prices = [...grid.querySelectorAll(".gift:not([hidden])")].map(card => Number(card.dataset.price));
      if (count) {
        const min = Math.min(...prices), max = Math.max(...prices);
        jump.lastChild.textContent = " · ฿" + min + (max > min ? "–" + max : "");
      }
    });
  }
  finder.hidden = false;
  finder.addEventListener("input", filter);
  reset.onclick = () => {
    query.value = budget.value = scent.value = "";
    filter();
    query.focus();
  };
  const copyBox = document.querySelector(".order-copy");
  const copyStatus = document.querySelector("#copyStatus");
  const manual = copyBox.querySelector("textarea");
  let orderText = "";
  document.querySelector("#copyOrder").onclick = async () => {
    const text = orderText;
    try {
      await navigator.clipboard.writeText(text);
      if (text === orderText) copyStatus.textContent = say("คัดลอกแล้ว", "Copied", "已复制", "コピーしました");
    } catch {
      if (text !== orderText) return;
      manual.hidden = false;
      manual.value = text;
      manual.focus();
      manual.select();
      copyStatus.textContent = say("เลือกข้อความแล้ว กดคัดลอกได้เลย", "Text selected. Choose Copy.", "已选中，请复制。", "選択した文章をコピーしてください。");
    }
  };
  function save() {
    try { sessionStorage.setItem(key, JSON.stringify(qty)); } catch {}
  }
  function adjust(i, delta) {
    qty[i] = Math.max(0, Math.min(99, qty[i] + delta));
    save();
    render();
  }

  const make = (tag,text,cls) => {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (cls) node.className = cls;
    return node;
  };
  const button = (label,fn) => {
    const b = make("button",label,"action");
    b.type = "button";
    b.onclick = fn;
    return b;
  };
  const nameOf = i => ["h3","p"].map(sel => gifts[i].querySelector(sel).dataset[lang]).join(" · ");
  const priceOf = i => Number(gifts[i].dataset.price);
  const guide = document.querySelector(".scent-guide");
  const extras = make("div",null,"extras");
  guide.before(extras);
  extras.append(guide);
  const section = title => {
    const details = make("details");
    details.append(make("summary",title));
    extras.append(details);
    return details;
  };
  const sets = section(say("เลือกชุดของฝาก","Gift sets","伴手礼组合","おみやげセット"));
  const story = section(say("เรื่องเล่าของยาดม","The story of ya dom","认识泰国鼻通","ヤードムのある日常"));
  story.append(make("p",say(
    "ลองสังเกตคนข้าง ๆ ตอนรอรถกลางแดดกรุงเทพฯ คุณอาจเห็นใครหยิบหลอดเล็ก ๆ ขึ้นมาดมแล้วเก็บกลับเข้ากระเป๋า ยาดมเป็นของติดตัวที่คนไทยคุ้นเคย ทั้งแบบกระปุกสมุนไพรและแบบหลอดกลิ่นเย็น เลือกกลิ่นที่ทำให้นึกถึงทริปนี้ไว้สักชิ้น หรือแบ่งแผงให้เพื่อนลองคนละหลอด",
    "Waiting for a bus in the Bangkok heat, you might see someone take a small tube from a pocket, pause for a sniff and tuck it away. That’s ya dom, an everyday Thai companion. Some people carry a jar of fragrant herbs, others a cool mint stick. Take home the scent that reminds you of your trip, or share a pack with friends.",
    "在曼谷炎热的街头等车时，你也许会看到有人从口袋里拿出小管，闻一闻又收起来。这就是泰国人常随身携带的鼻通，泰语叫 ya dom。有人喜欢一罐草本香，有人偏爱清凉薄荷棒。挑一种让你想起曼谷的香气，或买一板分给朋友。",
    "暑いバンコクでバスを待つ間、ポケットから小さな筒を取り出し、香りをかいでしまう人を見かけるかもしれません。これがタイでおなじみのヤードム。ハーブの小瓶を持ち歩く人も、ミントのスティックを選ぶ人もいます。旅を思い出す香りをひとつ、あるいは友人と分ける6本入りをどうぞ。"
  )));
  // Each row offers one jar and one six-pack with a related aroma.
  const choices = [
    [say("สมุนไพร","Herbal","草本","ハーブ"),0,7],
    [say("เย็นชัด","Extra cool","清凉","清涼感"),6,9],
    [say("กลิ่นอ่อน","Gentle","柔和","穏やか"),4,13],
    [say("ส้ม","Citrus","柑橘","柑橘"),null,10],
    [say("สีสันสดใส","Colourful gifts","缤纷好礼","カラフル"),5,14]
  ];
  const quiz = make("div",null,"quiz");
  const preference = make("select"), format = make("select");
  choices.forEach(([label],i) => preference.add(new Option(label,i)));
  format.add(new Option(say("กระปุก","Jar","单罐","小瓶"),1));
  format.add(new Option(say("แผง 6 หลอด","Pack of 6","六支装","6本入り"),2));
  for (const [label,select] of [[say("1. ชอบแบบไหน","1. Preference","1. 偏好","1. お好み"),preference],[say("2. เลือกขนาด","2. Format","2. 包装","2. タイプ"),format]]) {
    const item = make("label",label);
    item.append(select);
    quiz.append(item);
  }
  const result = make("div",null,"pick");
  result.setAttribute("aria-live","polite");
  const recommend = () => {
    const row = choices[preference.value];
    format.options[0].disabled = row[1] === null;
    if (row[1] === null) format.value = "2";
    const i = row[format.value];
    result.replaceChildren(make("strong",nameOf(i)+" · ฿"+priceOf(i)),button(say("ดูสินค้า","View product","查看商品","商品を見る"),() => {
      query.value = scent.value = budget.value = "";
      filter();
      gifts[i].querySelector(".zoom").focus({preventScroll:true});
      gifts[i].scrollIntoView({block:"center",behavior:"instant"});
    }));
  };
  quiz.onchange = recommend;
  guide.querySelector("summary").after(quiz,result);
  recommend();

  sets.append(make("p",say("รวมตามราคาปกติ ไม่มีห่อของขวัญเพิ่ม แก้จำนวนแยกได้ในตะกร้า","Regular prices, no extra gift wrapping. Adjust each quantity in your bag.","按单品原价合计，不另加礼品包装。可在购物车分别调整数量。","通常価格の合計です。ギフト包装は付きません。数量はカートで個別に変更できます。")));
  const bundles = [
    [say("เริ่มต้นที่กรุงเทพฯ","Bangkok Starter","曼谷初体验","バンコク入門"),[0,4]],
    [say("รวมกลิ่นสมุนไพร","Thai Herbal Collection","泰式草本精选","タイのハーブ"),[0,1,3]],
    [say("แบ่งให้เพื่อนและครอบครัว","Family & Friends","亲友分享装","家族と友人へ"),[8,14]],
    [say("ครบทุกแบบ","Complete Collection","全系列","全種類"),gifts.map((_,i) => i)]
  ];
  const bundleButtons = [];
  for (const [title,ids] of bundles) {
    const box = make("div",null,"bundle");
    const price = ids.reduce((sum,i) => sum + priceOf(i),0);
    const info = make("div");
    info.append(make("strong",title+" · ฿"+price),make("small",ids.length === gifts.length ?
      say("ครบ 15 รุ่น · 7 กระปุก + 8 แผง","All 15 varieties · 7 jars + 8 packs","全部15款 · 7罐 + 8板","全15種類 · 7瓶＋8パック") :
      ids.map(nameOf).join(" + ") + (ids[0] >= 7 ? say(" · 2 แผง"," · 2 packs"," · 2板"," · 2パック") : say(" · กระปุก"," · jars"," · 罐装"," · 小瓶"))));
    const add = button(say("เพิ่มทั้งชุด","Add set","加入整组","セット追加"),() => {
      if (ids.some(i => qty[i] >= 99)) return;
      ids.forEach(i => qty[i]++);
      save();
      render();
      review.focus({preventScroll:true});
      review.scrollIntoView({block:"start",behavior:"instant"});
    });
    bundleButtons.push({add,ids});
    box.append(info,add);
    sets.append(box);
  }
  const tags = new Map([
    [0,say("สมุนไพรไทย","Thai herbal","泰式草本","タイハーブ")],
    [4,say("หอมละมุน","Soft floral","淡雅花香","花の香り")],
    [8,say("คลาสสิก","Thai classic","经典款","定番")],
    [9,say("เย็นชัด","Extra cool","清凉","清涼感")],
    [10,say("กลิ่นผลไม้","Citrus","果香","柑橘系")],
    [14,say("เหมาะเป็นของฝาก","Gift pick","送礼推荐","ギフト向き")]
  ]);
  for (const [i,tag] of tags) gifts[i].querySelector(".photo > span").append(make("b",tag,"ribbon"));

  function render() {
    for (const {add,ids} of bundleButtons) add.disabled = ids.some(i => qty[i] >= 99);



    document.querySelectorAll("[data-th][data-en]").forEach(el => {
      el.textContent = el.dataset[lang] ?? el.dataset.en;
    });
    filter();
    copyStatus.textContent = "";
    manual.hidden = true;
    let count = 0, sum = 0, packs = 0;
    const message = [say("สนใจของฝากจาก House of Happiness", "Hello, I'd like to order souvenirs from House of Happiness.", "您好，我想订购 House of Happiness 的伴手礼。", "House of Happiness のおみやげを注文したいです。")];
    lines.replaceChildren();
    gifts.forEach((card, i) => {
      const unit = card.closest(".packs") ? say("แผง 6 หลอด", "6-pack", "每板6支", "6本入り") : say("กระปุก", "jar", "罐", "小瓶");
      const name = card.querySelector("h3").textContent + " · " + card.querySelector("p").textContent + " (" + unit + ")";
      const [minus, plus] = card.querySelectorAll(".stepper button");
      minus.setAttribute("aria-label", say("ลด ", "Remove ", "减少 ", "減らす ") + name);
      plus.setAttribute("aria-label", say("เพิ่ม ", "Add ", "增加 ", "増やす ") + name);
      minus.disabled = qty[i] === 0;
      plus.disabled = qty[i] === 99;
      card.querySelector("output").value = qty[i];
      card.classList.toggle("chosen", qty[i] > 0);
      if (!qty[i]) return;
      if (card.closest(".packs")) packs += qty[i];
      count += qty[i];
      const subtotal = qty[i] * Number(card.dataset.price);
      sum += subtotal;
      const item = name + " × " + qty[i];
      message.push(item + " = ฿" + subtotal);
      const row = document.createElement("li");
      const title = document.createElement("span");
      title.textContent = name;
      const step = card.querySelector(".stepper").cloneNode(true);
      step.querySelector("output").value = qty[i];
      step.querySelectorAll("button").forEach((button, side) => {
        button.onclick = () => {
          const index = [...lines.children].indexOf(row);
          adjust(i, side ? 1 : -1);
          const next = lines.children[Math.min(index, lines.children.length - 1)];
          const buttons = next?.querySelectorAll("button");
          const focus = buttons ? (buttons[side].disabled ? buttons[1-side] : buttons[side]) : review;
          focus.focus({preventScroll:true});
        };
      });
      const price = document.createElement("b");
      price.textContent = "฿" + subtotal;
      row.append(title,step,price);
      lines.append(row);
    });
    const jars = count - packs;
    const units = [
      jars && (jars + say(" กระปุก", jars === 1 ? " jar" : " jars", "罐", "瓶")),
      packs && (packs + say(" แผง", packs === 1 ? " pack" : " packs", "板", "パック"))
    ].filter(Boolean).join(" + ");
    const total = units + " · ฿" + sum;
    copyBox.hidden = !count;
    document.querySelector("#total").textContent = count ? say("ยอดประมาณ ", "Estimated total · ", "预计合计 · ", "概算合計 · ") + total : say("กด + เพื่อเลือกสินค้า หรือทักสอบถามได้เลย", "Tap + to add an item or chat with us directly.", "点按 + 选购或直接咨询。", "＋で商品を追加するか、お問い合わせください。");
    bag.textContent = say("ดูตะกร้า", "View bag", "购物车", "カート") + " · " + total + " →";
    bag.hidden = reviewing || !count;
    if (count) {
      message.push(say("ยอดประมาณ ", "Estimated total · ", "预计合计 · ", "概算合計 · ") + total);
      message.push(say("รบกวนยืนยันราคา สินค้าที่มี และเวลารับให้หน่อย", "Please confirm availability, price and pickup time.", "请确认库存、价格及取货时间。", "在庫、価格、受取時間をご確認ください。"));
    } else message[0] = say("ขอสอบถามเรื่องยาดมของฝากที่ House of Happiness", "Hello, which Thai inhalers are available at House of Happiness?", "您好，请问 House of Happiness 有哪些泰国鼻通？", "House of Happiness ではどのヤードムを購入できますか？");
    orderText = message.join("\n");
    const msg = encodeURIComponent(orderText);
    document.querySelector("#lineChat").href = "https://line.me/R/oaMessage/@060hvzok/?" + msg;
    document.querySelector("#waChat").href = "https://wa.me/66994419465?text=" + msg;
  }
  gifts.forEach((card, i) => card.querySelectorAll(".stepper button").forEach((btn, j) => {
    btn.addEventListener("click", () => adjust(i, j ? 1 : -1));
  }));
  // The front layout repeats one intact slot on five-stick source photos.
  // Keep the original angle as a single unmodified photo.
  const angle = document.querySelector(".angle");
  const cup = angle.parentNode.querySelector(".zoom");
  const front = cup.firstElementChild;
  const other = new Image();
  other.alt = "Golden Cup · Blue";
  angle.addEventListener("click", () => {
    if (!other.src) other.src = "/images/gifts/15.webp";
    cup.replaceChildren(cup.contains(front) ? other : front);
  });

  const viewer = document.querySelector("#viewer");
  const art = viewer.querySelector(".view-art");
  gifts.forEach(card => {
    const photo = card.querySelector(".photo");
    let zoom = photo.querySelector(".zoom");
    if (!zoom) {
      const img = photo.querySelector("img");
      zoom = document.createElement("button");
      zoom.className = "zoom";
      zoom.type = "button";
      zoom.setAttribute("aria-label", "Zoom · " + img.alt);
      img.replaceWith(zoom);
      zoom.append(img);
    }
    const i = gifts.indexOf(card);
    const unit = i < 7 ? say("1 กระปุก","1 jar","1罐","1瓶") : say("1 แผง 6 หลอด","1 pack of 6","1板6支","6本入り");
    zoom.setAttribute("aria-label",say("ดูรายละเอียด","View details","查看详情","詳細を見る")+" · "+nameOf(i));
    zoom.addEventListener("click", () => {
      const copy = make("div",null,"detail-copy");
      copy.append(make("strong",unit + " · ฿" + priceOf(i)),make("p",card.querySelector(".profile").textContent));
      const each = card.querySelector(".pack-cost span");
      if (each) copy.append(make("small",each.textContent));
      viewer.querySelector(".detail-copy")?.remove();
      art.after(copy);
      viewer.querySelector("#view-title").textContent =
        card.querySelector("h3").textContent + " · " + card.querySelector("p").textContent;
      art.style.setProperty("--tint", card.style.getPropertyValue("--tint"));
      art.replaceChildren(zoom.firstElementChild.cloneNode(true));
      viewer.showModal();
    });
  });
  viewer.querySelector(".dismiss").setAttribute("aria-label",say("ปิด","Close","关闭","閉じる"));
  manual.setAttribute("aria-label",say("รายการสั่งซื้อ","Order","订单","注文内容"));
  viewer.querySelector(".dismiss").onclick = () => viewer.close();
  viewer.addEventListener("click", e => { if (e.target === viewer) viewer.close(); });
  new IntersectionObserver(([entry]) => {
    reviewing = entry.isIntersecting;
    bag.hidden = reviewing || !qty.some(Boolean);
  }, {threshold: 0, rootMargin: "0px 0px -72px 0px"}).observe(review);
  document.addEventListener("langchange", () => {
    document.documentElement.lang = lang === "zh" ? "zh-Hans" : lang;
    render();
  });
  render();
})();

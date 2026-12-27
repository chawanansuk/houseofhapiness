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
  const track = (action,data={}) => { if(typeof hohTrack === "function") hohTrack("shop_"+action,{lang,...data}); };
  const requested = new URLSearchParams(location.search).get("lang");
  const locales = {th:"ไทย",en:"English",zh:"简体中文",ja:"日本語",tw:"繁體中文",ko:"한국어",vi:"Tiếng Việt"};
  const extra = ["zh","ja","tw","ko","vi"];
  const shopPath = code => (code === "th" ? "/" : "/" + code + "/") + "services.html";
  const lang = Object.hasOwn(locales, requested) ? requested : (document.body.dataset.locale || (window.HOH_LANG || "th"));
  const locale = ({zh:"zh-Hans",tw:"zh-Hant"})[lang] || lang;
  const say = (th,en,zh,ja,tw,ko,vi) => ({th,en,zh,ja,tw,ko,vi})[lang] ?? en;
  const {texts,menu} = window.shopLanguages;
  const localeIndex = extra.indexOf(lang);
  if (localeIndex >= 0) {
    for (const [key,pair] of Object.entries(menu)) {
      if (I18N[key]) I18N[key][getLang()] = pair[localeIndex];
    }
  }
  document.querySelectorAll("[data-en][data-th]").forEach(el => {
    const pair = texts[el.dataset.en];
    if (pair) extra.forEach((code,i) => el.dataset[code] = pair[i]);
  });
  document.addEventListener("DOMContentLoaded", () => {
    document.documentElement.lang = locale;
    if (requested && lang === requested) document.title = document.querySelector(".intro h1").textContent + " | SONGWAT HERB · House of Happiness";
    if (localeIndex >= 0) document.querySelectorAll(".navlinks a").forEach((a,i) => a.textContent = menu[i ? "bk.back" : "nav.guides"][localeIndex]);
    const select = document.createElement("select");
    select.setAttribute("aria-label",say("ภาษา","Language","语言","言語", "語言", "언어", "Ngôn ngữ"));
    for (const [code,label] of Object.entries(locales)) {
      select.add(new Option(label,code,false,code === lang));
    }
    select.onchange = () => {
      const next = select.value;
      const url = new URL(location.href);
      url.pathname = shopPath(next);
      url.searchParams.delete("lang");
      track("language",{to:next});
      if (["th","en"].includes(next)) {
        try { localStorage.setItem("hoh-lang",next); } catch {}
      }
      location.assign(url);
    };
    document.querySelector(".lang-toggle").replaceChildren(select);
    document.querySelector(".menu-btn")?.setAttribute("aria-label",say("เมนู","Menu","菜单","メニュー", "菜單", "메뉴", "Menu"));
    document.querySelector(".to-top")?.setAttribute("aria-label",say("กลับด้านบน","Back to top","回到顶部","ページ上部へ", "回到頂部", "맨 위로", "Lên đầu trang"));
    const home = document.querySelector('.mobile-menu [data-i18n="nav.services"]');
    if (home) home.href = location.pathname + location.search;
  });

  const normal = text => text.toLowerCase().replace(/[\s.·’'\-]+/g, "");
  const searchIndex = gifts.map(card => Object.keys(locales).map(lang =>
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
      say("พบ " + hits + " จาก " + gifts.length + " รุ่น", hits + " of " + gifts.length + " products", "共 " + gifts.length + " 款，找到 " + hits + " 款", "全" + gifts.length + "種類中" + hits + "件", "共 "+gifts.length+" 款，找到 "+hits+" 款", "총 "+gifts.length+"종 중 "+hits+"종", "Tìm thấy "+hits+"/"+gifts.length+" loại") :
      say("ไม่พบสินค้า ลองเปลี่ยนคำค้นหรือล้างตัวกรอง", "No matches. Try another search or clear filters.", "未找到商品，请换个词或清除筛选。", "該当なし。条件を変更してください。", "未找到商品，請換個詞或清除篩選。", "검색 결과가 없습니다. 조건을 변경해 보세요.", "Không tìm thấy. Hãy đổi từ khóa hoặc xóa bộ lọc.");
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
      if (text === orderText) copyStatus.textContent = say("คัดลอกแล้ว", "Copied", "已复制", "コピーしました", "已複製", "복사 완료", "Đã sao chép");
    } catch {
      if (text !== orderText) return;
      manual.hidden = false;
      manual.value = text;
      manual.focus();
      manual.select();
      copyStatus.textContent = say("เลือกข้อความแล้ว กดคัดลอกได้เลย", "Text selected. Choose Copy.", "已选中，请复制。", "選択した文章をコピーしてください。", "已選中，請複製。", "선택한 글을 복사하세요.", "Đã chọn văn bản. Hãy nhấn sao chép.");
    }
  };
  function save() {
    try { sessionStorage.setItem(key, JSON.stringify(qty)); } catch {}
  }
  function adjust(i, delta) {
    track(delta > 0 ? "add" : "remove",{item:i+1});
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
  const sets = section(say("เลือกชุดของฝาก","Gift sets","伴手礼组合","おみやげセット", "伴手禮組合", "선물 세트", "Bộ quà tặng"));
  const story = section(say("เรื่องเล่าของยาดม","The story of ya dom","认识泰国鼻通","ヤードムのある日常", "認識泰國鼻通", "야돔 이야기", "Chuyện về ya dom"));
  story.append(make("p",say(
    "ลองสังเกตคนข้าง ๆ ตอนรอรถกลางแดดกรุงเทพฯ คุณอาจเห็นใครหยิบหลอดเล็ก ๆ ขึ้นมาดมแล้วเก็บกลับเข้ากระเป๋า ยาดมเป็นของติดตัวที่คนไทยคุ้นเคย ทั้งแบบกระปุกสมุนไพรและแบบหลอดกลิ่นเย็น เลือกกลิ่นที่ทำให้นึกถึงทริปนี้ไว้สักชิ้น หรือแบ่งแผงให้เพื่อนลองคนละหลอด",
    "Waiting for a bus in the Bangkok heat, you might see someone take a small tube from a pocket, pause for a sniff and tuck it away. That’s ya dom, an everyday Thai companion. Some people carry a jar of fragrant herbs, others a cool mint stick. Take home the scent that reminds you of your trip, or share a pack with friends.",
    "在曼谷炎热的街头等车时，你也许会看到有人从口袋里拿出小管，闻一闻又收起来。这就是泰国人常随身携带的鼻通，泰语叫 ya dom。有人喜欢一罐草本香，有人偏爱清凉薄荷棒。挑一种让你想起曼谷的香气，或买一板分给朋友。",
    "暑いバンコクでバスを待つ間、ポケットから小さな筒を取り出し、香りをかいでしまう人を見かけるかもしれません。これがタイでおなじみのヤードム。ハーブの小瓶を持ち歩く人も、ミントのスティックを選ぶ人もいます。旅を思い出す香りをひとつ、あるいは友人と分ける6本入りをどうぞ。"
  , "在曼谷炎熱的街頭等車時，你也許會看到有人從口袋里拿出小管，聞一聞又收起來。這就是泰國人常隨身攜帶的鼻通，泰語叫 ya dom。有人喜歡一罐草本香，有人偏愛清涼薄荷棒。挑一種讓你想起曼谷的香氣，或買一板分給朋友。", "방콕의 더위 속에서 버스를 기다리다 보면 작은 통을 꺼내 향을 맡고 다시 주머니에 넣는 사람을 볼 수 있어요. 태국인의 일상에 함께하는 야돔입니다. 허브가 담긴 병이나 시원한 민트 스틱 중 여행을 떠올리게 하는 향을 골라 보세요.", "Khi chờ xe buýt dưới nắng Bangkok, bạn có thể thấy ai đó lấy một ống nhỏ ra hít rồi cất vào túi. Đó là ya dom, vật dụng quen thuộc của người Thái. Có người thích lọ thảo mộc, có người thích ống bạc hà. Hãy chọn mùi gợi nhớ chuyến đi.")));
  // Each row offers one jar and one six-pack with a related aroma.
  const choices = [
    [say("สมุนไพร","Herbal","草本","ハーブ", "草本", "허브", "Thảo mộc"),0,7],
    [say("เย็นชัด","Extra cool","清凉","清涼感", "清涼", "강한 청량감", "Mát mạnh"),6,9],
    [say("กลิ่นอ่อน","Gentle","柔和","穏やか", "柔和", "은은한 향", "Dịu nhẹ"),4,13],
    [say("ส้ม","Citrus","柑橘","柑橘", "柑橘", "시트러스", "Cam"),null,10],
    [say("สีสันสดใส","Colourful gifts","缤纷好礼","カラフル", "繽紛好禮", "알록달록 선물", "Quà nhiều màu"),5,14]
  ];
  const quiz = make("div",null,"quiz");
  const preference = make("select"), format = make("select");
  choices.forEach(([label],i) => preference.add(new Option(label,i)));
  format.add(new Option(say("กระปุก","Jar","单罐","小瓶", "單罐", "병", "Lọ"),1));
  format.add(new Option(say("แผง 6 หลอด","Pack of 6","六支装","6本入り", "六支裝", "6개입", "Vỉ 6 ống"),2));
  for (const [label,select] of [[say("1. ชอบแบบไหน","1. Preference","1. 偏好","1. お好み", "1. 偏好", "1. 취향", "1. Sở thích"),preference],[say("2. เลือกขนาด","2. Format","2. 包装","2. タイプ", "2. 包裝", "2. 형태", "2. Dạng"),format]]) {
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
    result.replaceChildren(make("strong",nameOf(i)+" · ฿"+priceOf(i)),button(say("ดูสินค้า","View product","查看商品","商品を見る", "查看商品", "상품 보기", "Xem sản phẩm"),() => {
      query.value = scent.value = budget.value = "";
      filter();
      gifts[i].querySelector(".zoom").focus({preventScroll:true});
      gifts[i].scrollIntoView({block:"center",behavior:"instant"});
    }));
  };
  quiz.onchange = () => {recommend(); track("pick",{choice:preference.value,format:format.value});};
  guide.querySelector("summary").after(quiz,result);
  recommend();

  sets.append(make("p",say("รวมตามราคาปกติ ไม่มีห่อของขวัญเพิ่ม แก้จำนวนแยกได้ในตะกร้า","Regular prices, no extra gift wrapping. Adjust each quantity in your bag.","按单品原价合计，不另加礼品包装。可在购物车分别调整数量。","通常価格の合計です。ギフト包装は付きません。数量はカートで個別に変更できます。", "按單品原價合計，不另加禮品包裝。可在購物車分別調整數量。", "정상가 합계이며 선물 포장은 포함되지 않습니다. 장바구니에서 수량을 조절하세요.", "Tính theo giá lẻ, không kèm gói quà. Bạn có thể chỉnh số lượng trong giỏ.")));
  const bundles = [
    [say("เริ่มต้นที่กรุงเทพฯ","Bangkok Starter","曼谷初体验","バンコク入門", "曼谷初體驗", "방콕 입문", "Khám phá Bangkok"),[0,4]],
    [say("รวมกลิ่นสมุนไพร","Thai Herbal Collection","泰式草本精选","タイのハーブ", "泰式草本精選", "태국 허브 모음", "Thảo mộc Thái"),[0,1,3]],
    [say("แบ่งให้เพื่อนและครอบครัว","Family & Friends","亲友分享装","家族と友人へ", "親友分享裝", "가족과 친구", "Gia đình và bạn bè"),[8,14]],
    [say("ครบทุกแบบ","Complete Collection","全系列","全種類", "全系列", "전 제품 모음", "Trọn bộ"),gifts.map((_,i) => i)]
  ];
  const hong = say("ผู้ก่อตั้งหงส์ไทยเริ่มจากการขายของในย่านตลาดพลู กรุงเทพฯ", "Hong Thai’s founder started out as a street vendor in Bangkok’s Talat Phlu neighbourhood.", "Hong Thai 创办人早年在曼谷哒叻普一带摆摊。", "Hong Thai の創業者はバンコクのタラートプルーで露店を営んでいました。", "Hong Thai 創辦人早年在曼谷噠叻普一帶擺攤。", "Hong Thai 창업자는 방콕 딸랏플루에서 노점상으로 시작했어요.", "Người sáng lập Hong Thai từng bán hàng rong ở Talat Phlu, Bangkok.");
  const han = say("หนุมานใช้สีแยกสองสูตรในร้าน ฉลากเหลืองเป็นสมุนไพร ส่วนกระปุกฟ้าเป็นพิมเสนน้ำ", "Hanuman tells its two formulas apart by colour. Here, yellow marks the herbs and blue the liquid borneol.", "Hanuman 用黄色标示草本款，蓝色为液体冰片款。", "Hanuman は黄色がハーブ、青が液体の竜脳です。", "Hanuman 用黃色標示草本款，藍色為液體冰片款。", "Hanuman의 노란 라벨은 허브, 파란 병은 액상 용뇌예요.", "Hanuman dùng nhãn vàng cho thảo mộc và lọ xanh cho borneol lỏng.");
  const green = say("กรีนเซเว่นเปลี่ยนอารมณ์ของยาดมกระปุกด้วยกลิ่นลาเวนเดอร์ในรุ่นฝาม่วง คู่กับสมุนไพรฝาเขียว", "Green Seven pairs a green-lidded herbal jar with a purple-lidded lavender version of the same pocket format.", "Green Seven 把草本与薰衣草装入同款小罐，以绿盖和紫盖区分。", "Green Seven は同じ形の小瓶で緑のハーブと紫のラベンダーを展開。", "Green Seven 把草本與薰衣草裝入同款小罐，以綠蓋和紫蓋區分。", "Green Seven은 같은 병에 초록색 허브와 보라색 라벤더를 담았어요.", "Green Seven dùng cùng kiểu lọ cho bản thảo mộc nắp xanh và oải hương nắp tím.");
  const pastel = say("Pastel จาก Multiply by Eight นำสีสันมาใช้กับของพกติดตัว ตั้งแต่รุ่นแคปซูลจนถึงหลอดฝาติด", "Pastel by Multiply by Eight brings colour to everyday objects, from capsule jars to sticks with attached caps.", "Multiply by Eight 的 Pastel 将缤纷色彩带到胶囊罐和连盖鼻通上。", "Multiply by Eight の Pastel はカプセル型やふた一体型に彩りを添えます。", "Multiply by Eight 的 Pastel 將繽紛色彩帶到膠囊罐和連蓋鼻通上。", "Multiply by Eight의 Pastel은 캡슐 병부터 일체형 스틱까지 색을 살렸어요.", "Pastel của Multiply by Eight mang sắc màu vào lọ hình viên nang và ống nắp liền.");
  const tan = say("แทนใจออกแบบยาดมให้พกติดตัวได้เหมือนของใช้ชิ้นโปรด จุดสังเกตคือหัวดมคู่ใต้ฝาใส", "Tan Jai rethought the inhaler as an everyday accessory, with twin tips under a clear cap.", "Tan Jai 将鼻通设计成随身小物，透明盖下是双吸头。", "Tan Jai は毎日持ち歩ける小物として透明なふたの下に二つの吸い口を設けました。", "Tan Jai 將鼻通設計成隨身小物，透明蓋下是雙吸頭。", "Tan Jai는 일상 소품처럼 투명 뚜껑 아래 두 개의 흡입구를 넣었어요.", "Tan Jai biến ống hít thành phụ kiện với hai đầu hít dưới nắp trong.");
  const golden = say("เรื่องของถ้วยทองเริ่มจากยาหม่องที่คิดค้นในร้านขายของชำย่านตลาดพลูเมื่อปี 1944", "Golden Cup traces its roots to a balm created in a Talat Phlu grocery shop in 1944.", "金杯的故事始于1944年在曼谷哒叻普杂货店研制的药膏。", "Golden Cup の原点は1944年にタラートプルーの雑貨店で生まれたバームです。", "金杯的故事始於1944年在曼谷噠叻普雜貨店研制的藥膏。", "Golden Cup은 1944년 딸랏플루 식료품점에서 만든 밤에서 시작됐어요.", "Golden Cup bắt nguồn từ loại cao được tạo ra ở tiệm tạp hóa Talat Phlu năm 1944.");
  const poy = say("โป๊ยเซียนมีจุดเริ่มต้นจากร้านสมุนไพรเล็ก ๆ ในเยาวราชเมื่อปี 1936", "Poy-Sian’s story began in a small herbal shop in Bangkok’s Chinatown in 1936.", "Poy-Sian 源自1936年曼谷唐人街的一间草药店。", "Poy-Sian の始まりは1936年、バンコクの中華街の小さな薬草店でした。", "Poy-Sian 源自1936年曼谷唐人街的一間草藥店。", "Poy-Sian은 1936년 방콕 차이나타운의 작은 약초 가게에서 시작했어요.", "Poy-Sian khởi nguồn từ một tiệm thảo mộc ở khu phố Hoa Bangkok năm 1936.");
  const field = say("เบอร์แทรม ผู้ผลิตเซียงเพียว เปิดตัว Peppermint Field เพื่อเล่าเรื่องกลิ่นหอมผ่านยาดมพกพา", "Bertram, the maker of Siangpure, launched Peppermint Field as a line of aromatic inhalers.", "生产 Siangpure 的 Bertram 后来推出了 Peppermint Field 芳香鼻通系列。", "Siangpure のメーカー Bertram が香りを楽しむ Peppermint Field を発売しました。", "生產 Siangpure 的 Bertram 後來推出了 Peppermint Field 芳香鼻通系列。", "Siangpure 제조사 Bertram이 향을 담은 Peppermint Field를 선보였어요.", "Bertram, nhà sản xuất Siangpure, đã ra mắt dòng ống hít thơm Peppermint Field.");
  const tiger = say("รากของตราเสืออยู่ที่ร้านสมุนไพรของครอบครัวออว์ในย่างกุ้ง ก่อนที่พี่น้องฮอว์และพาร์จะสานต่อ", "Tiger Balm grew from the Aw family’s herbal shop in Yangon, carried on by brothers Haw and Par.", "虎标源自仰光胡家的药铺，后来由胡文虎与胡文豹兄弟传承。", "タイガーバームはヤンゴンの薬草店から始まり、ホーとパーの兄弟が受け継ぎました。", "虎標源自仰光胡家的藥鋪，後來由胡文虎與胡文豹兄弟傳承。", "타이거밤은 양곤의 가족 약초 가게에서 시작해 형제가 이어 갔어요.", "Tiger Balm bắt nguồn từ tiệm thảo mộc gia đình ở Yangon, do anh em Haw và Par kế nghiệp.");
  const siang = say("ก่อนจะมียาดมหลอดแดงขาว เซียงเพียวเป็นที่รู้จักจากน้ำมันเซียงเพียว", "Before the red and white inhaler, Siangpure was known for its bottled herbal oil.", "在红白鼻通之前，Siangpure 已以瓶装药油闻名。", "赤と白のスティックの前から、Siangpure は瓶入りのオイルで知られていました。", "在紅白鼻通之前，Siangpure 已以瓶裝藥油聞名。", "빨간색과 흰색 스틱 이전에 Siangpure는 병에 든 오일로 알려졌어요.", "Trước mẫu ống đỏ trắng, Siangpure nổi tiếng với dầu thảo mộc đóng chai.");
  const background = [hong,han,han,green,green,pastel,tan,golden,poy,field,field,tiger,siang,field,pastel];
  const shareLabel = say("แชร์", "Share", "分享", "共有", "分享", "공유", "Chia sẻ");
  const copied = say("คัดลอกลิงก์แล้ว", "Link copied", "已复制链接", "リンクをコピーしました", "已複製鏈接", "링크 복사 완료", "Đã sao chép liên kết");
  function shareButton(ids,title,custom=false) {
    const b = button(shareLabel,async () => {
      const url = new URL(shopPath(lang),location.origin);
      url.hash = (custom?"plan-":"gift-")+ids.map(i=>i+1).join("-");
      try {
        if (navigator.share) await navigator.share({title,text:title,url:url.href});
        else {
          await navigator.clipboard.writeText(url.href);
          b.textContent = copied;
          setTimeout(()=>b.textContent=shareLabel,2400);
        }
        track("share",{items:ids.length});
      } catch(e) {
        if (e.name !== "AbortError") window.prompt(shareLabel,url.href);
      }
    });
    b.classList.add("share");
    b.setAttribute("aria-label",shareLabel+" · "+title);
    return b;
  }
  function openShare() {
    if (/^#plan-\d{1,2}(-\d{1,2}){0,98}$/.test(location.hash)) {
      const list=location.hash.slice(6).split("-").map(n=>Number(n)-1);
      if(list.some(i=>!gifts[i]) || sum(list)>9900)return;
      draft=list;
      budgetInput.value=sum(list);
      planner.open=true;
      drawDraft();
      planner.scrollIntoView({block:"start"});
      return;
    }
    if (!/^#gift-\d{1,2}(-\d{1,2}){0,14}$/.test(location.hash)) return;
    const ids = location.hash.slice(6).split("-").map(n=>Number(n)-1);
    if (ids.some(i=>!gifts[i]) || new Set(ids).size !== ids.length) return;
    if (ids.length===1) {
      gifts[ids[0]].querySelector(".zoom").click();
      return;
    }
    const index = bundles.findIndex(([,list])=>list.join()===ids.join());
    if(index>=0) {
      sets.open=true;
      const target=sets.querySelectorAll(".bundle")[index];
      target.classList.add("shared");
      target.scrollIntoView({block:"center"});
    }
  }
  window.addEventListener("hashchange",openShare);
  const compare = section(say("เทียบสินค้า 2–4 รุ่น", "Compare 2–4 products", "比较 2–4 款", "2〜4種類を比較", "比較 2–4 款", "2~4종 비교", "So sánh 2–4 loại"));
  const selection = make("div",null,"compare-options");
  const tableBox = make("div",null,"comparison");
  tableBox.tabIndex=0;
  const formatName = i=>i<7 ? say("กระปุก", "Jar", "罐", "小瓶", "罐", "병", "Lọ") : say("แผง 6 หลอด", "6-pack", "六支装", "6本入り", "六支裝", "6개입", "Vỉ 6 ống");
  const scentText = i=>gifts[i].dataset.scent.split(" ").filter(Boolean).map(s=>scent.querySelector('option[value="'+s+'"]').dataset[lang]).join(" · ") || "Original";
  const ingredients = ["Menthol · Camphor · Borneol","Cardamom","Borneol",null,null,null,null,null,"Menthol · Eucalyptus",null,"Orange oil",null,"Menthol · Eucalyptus oil",null,null];
  function compareNow() {
    const ids = [...selection.children].map(s=>Number(s.value)).filter(i=>i>=0);
    for (const sel of selection.children) for(const opt of sel.options) opt.disabled=ids.includes(+opt.value)&&!opt.selected;
    const table=make("table");
    const rows=[
      ["",i=>nameOf(i)],
      [ say("กลิ่น", "Scent", "香气", "香り", "香氣", "향", "Mùi"),scentText],
      [ say("ส่วนผสมที่ระบุ", "Listed ingredients", "已知成分", "記載成分", "已知成分", "표기 성분", "Thành phần"),i=>ingredients[i]||say("ดูฉลาก", "See label", "见包装", "ラベル参照", "見包裝", "라벨 참조", "Xem nhãn")],
      [ say("รูปแบบ", "Format", "包装", "タイプ", "包裝", "형태", "Dạng"),formatName],
      [ say("ราคา", "Price", "价格", "価格", "價格", "가격", "Giá"),i=>"฿"+priceOf(i)],
      [ say("ต่อชิ้น", "Per item", "单价", "単価", "單價", "개당", "Đơn giá"),i=>"฿"+Number((priceOf(i)/(i<7?1:6)).toFixed(2))],
      [ say("เหมาะกับ", "Ideal for", "适合", "おすすめ", "適合", "추천", "Phù hợp"),i=>i<7?say("ใช้เอง", "Personal", "自用", "自分用", "自用", "개인용", "Cá nhân"):say("แบ่งกัน", "Sharing", "分享", "配る", "分享", "나눔", "Chia sẻ")]
    ];
    rows.forEach(([label,get],r)=>{
      const tr=table.insertRow();
      const th=make("th",label); th.scope="row"; tr.append(th);
      for(const i of ids) {
        const td=make(r?"td":"th",get(i)); if(!r)td.scope="col";
        tr.append(td);
      }
    });
    tableBox.replaceChildren(table);
  }
  for(let n=0;n<4;n++) {
    const sel=make("select");
    sel.setAttribute("aria-label",compare.firstChild.textContent+" "+(n+1));
    if(n>1)sel.add(new Option("+ "+(n+1),"-1"));
    gifts.forEach((card,i)=>sel.add(new Option(nameOf(i),i)));
    sel.value=[0,8,-1,-1][n];
    selection.append(sel);
  }
  selection.onchange=()=>{compareNow();track("compare")};
  compare.append(selection,tableBox);
  compareNow();
  const planner = section(say("จัดชุดตามงบ", "Build by budget", "按预算搭配", "予算で選ぶ", "按預算搭配", "예산별 구성", "Theo ngân sách"));
  const party = section(say("ซื้อฝากกี่คน", "Gifts by group size", "按人数选购", "人数で選ぶ", "按人數選購", "인원별 선물", "Theo số người"));
  extras.prepend(planner,party,compare);
  const addLabel = say("เพิ่มทั้งชุด", "Add set", "加入整组", "セット追加", "加入整組", "세트 담기", "Thêm bộ");
  const limitText = say("เกิน 99 ต่อรุ่น", "Max 99 per product", "每款最多99件", "各99点まで", "每款最多99件", "상품당 최대 99개", "Tối đa 99 mỗi loại");
  function addPlan(list,source,b) {
    const next=qty.slice();
    for (const i of list) if (++next[i]>99) {b.textContent=limitText;return;}
    next.forEach((n,i)=>qty[i]=n);
    save();render();track("plan_add",{source});
    review.focus({preventScroll:true});
    review.scrollIntoView({block:"start",behavior:"instant"});
  }
  const numberField = (where,label,value,min,max)=>{
    const box=make("label",label);
    const input=make("input"); input.type="number"; input.inputMode="numeric";
    Object.assign(input,{min,max,value,required:true});
    box.append(input); where.append(box); return input;
  };
  const budgetInput=numberField(planner,say("งบสำหรับชุดนี้ (฿)", "Set budget (฿)", "本组预算 (฿)", "セット予算 (฿)", "本組預算 (฿)", "세트 예산 (฿)", "Ngân sách bộ này (฿)"),500,30,9900);
  const presets=make("div",null,"presets");
  const contents=make("div",null,"plan-items");
  const amount=make("p");amount.setAttribute("aria-live","polite");
  let draft=[];
  const sum = list=>list.reduce((total,i)=>total+priceOf(i),0);
  const commit=button(addLabel,()=>addPlan(draft,"budget",commit));
  const leftLabel=say("เงินเหลือ", "Remaining", "剩余", "残り", "剩餘", "잔액", "Còn lại");
  const addOne=button(say("+ เพิ่มสินค้า", "+ Add item", "+ 添加商品", "+ 商品を追加", "+ 添加商品", "+ 상품 추가", "+ Thêm món"),()=>{
    draft.push(1); drawDraft();
  });
  const customShare=make("span");
  const drawDraft=()=>{
    customShare.replaceChildren();
    if(draft.length)customShare.append(shareButton(draft.slice(),planner.firstChild.textContent,true));
    contents.replaceChildren();
    const left=budgetInput.valueAsNumber-sum(draft);
    amount.textContent="฿"+sum(draft)+" · "+leftLabel+" ฿"+left;
    commit.disabled=!draft.length||left<0;
    commit.textContent=addLabel;
    addOne.disabled=left<30 || draft.length>=99;
    const groups=new Map();
    draft.forEach((id,k)=>{if(!groups.has(id))groups.set(id,[]);groups.get(id).push(k);});
    groups.forEach((indices,i)=>{
      const line=make("div",null,"plan-row");
      const sel=make("select");
      sel.setAttribute("aria-label",nameOf(i));
      gifts.forEach((_,id)=>{
        const opt=new Option(nameOf(id)+" · ฿"+priceOf(id),id);
        opt.disabled=priceOf(id)>left+priceOf(i);
        sel.add(opt);
      });
      sel.value=i;
      sel.onchange=()=>{draft[indices[0]]=Number(sel.value);drawDraft()};
      const minus=button("−",()=>{draft.splice(indices[0],1);drawDraft()});
      const plus=button("+",()=>{draft.push(i);drawDraft()});
      plus.disabled=priceOf(i)>left||draft.length>=99;
      [minus,plus].forEach(b=>b.setAttribute("aria-label",b.textContent+" "+nameOf(i)));
      line.append(sel,minus,make("b",String(indices.length)),plus);
      contents.append(line);
    });
  };
  function suggest() {
    const cap=budgetInput.valueAsNumber;
    if(!budgetInput.validity.valid){
      amount.textContent="฿30 – ฿9,900";
      customShare.replaceChildren();contents.replaceChildren();addOne.disabled=commit.disabled=true;return;
    }
    draft=[];
    const order=[0,8,4,10,1,14,7,3,11,5,13,6,2,12,9];
    for(let n=0;n<99;n++){
      const remaining=cap-sum(draft);
      const choices=order.filter(i=>priceOf(i)<=remaining);
      if (!choices.length)break;
      const unique=choices.filter(i=>!draft.includes(i));
      const pool=unique.length?unique:choices;
      draft.push(pool.find(i=>remaining===priceOf(i)||remaining-priceOf(i)>=30)??pool[0]);
    }
    drawDraft();
  }
  [300,500,1000].forEach(n=>presets.append(button("฿"+n,()=>{budgetInput.value=n;suggest();track("budget")})));
  planner.append(presets,contents,amount,addOne,commit,customShare);
  budgetInput.oninput=suggest;
  budgetInput.onchange=()=>track("budget");
  suggest();
  const people=numberField(party,say("จำนวนผู้รับ · คนละ 1 หลอด", "People · one stick each", "人数 · 每人一支", "人数 · 1人1本", "人數 · 每人一支", "인원 · 1인 1개", "Số người · mỗi người một ống"),12,1,594);
  const proposals=make("div");
  party.append(proposals);
  const peoplePlans=()=>{
    proposals.replaceChildren();
    if(!people.validity.valid){proposals.textContent="1 – 594";return;}
    const n=people.valueAsNumber,packs=Math.ceil(n/6);
    proposals.append(make("p",packs+" × 6 · "+say("เหลือ", "Spare sticks", "多余支数", "余り", "多餘支數", "여분", "Ống dư")+" "+(packs*6-n)));
    for(const [label,ids] of [
      [ say("ประหยัด", "Value", "实惠", "お手頃", "實惠", "알뜰", "Tiết kiệm"),[8]],
      [ say("กลิ่นส้มและมิ้นต์", "Orange & mint", "甜橙与薄荷", "オレンジとミント", "甜橙與薄荷", "오렌지와 민트", "Cam và bạc hà"), [10,8]],
      [ say("คละสี", "Colour mix", "缤纷色彩", "色違い", "繽紛色彩", "여러 색상", "Nhiều màu"), [14]]
    ]) {
      const list=Array.from({length:packs},(_,k)=>ids[k%ids.length]);
      const row=make("div",null,"bundle");
      const info=make("div");
      const used=[...new Set(list)];
      info.append(make("strong",(packs===1&&ids.length===2?scent.querySelector('[value=citrus]').dataset[lang]:label)+" · ฿"+sum(list)),
        make("small",used.map(i=>nameOf(i)+" × "+list.filter(x=>x===i).length).join(" + ")),
        make("small","฿"+(sum(list)/n).toFixed(2)+" "+say("ต่อคน", "per person", "每人", "1人あたり", "每人", "1인당", "mỗi người")));
      const add=button(addLabel,()=>addPlan(list,"people",add));
      row.append(info,add,shareButton(list,label,true)); proposals.append(row);
    }
  };
  people.oninput=peoplePlans;people.onchange=()=>track("group");
  peoplePlans();
  [planner,party,compare,guide,sets,story].forEach((panel,i)=>{
    panel.name="shop-tools";
    panel.addEventListener("toggle",()=>{
      if(panel.open && !location.hash && panel.getBoundingClientRect().top>window.innerHeight*0.55) panel.scrollIntoView({block:"start"});
    });
    panel.addEventListener("toggle",()=>{if(panel.open) track("tool",{panel:i+1})});
  });
  finder.addEventListener("change",()=>track("filter",{scent:scent.value,price:budget.value}));
  for (const id of ["lineChat","waChat","copyOrder"]) document.getElementById(id).addEventListener("click",()=>track("intent",{channel:id,selected:qty.filter(Boolean).length}));

  const bundleButtons = [];
  for (const [title,ids] of bundles) {
    const box = make("div",null,"bundle");
    const price = ids.reduce((sum,i) => sum + priceOf(i),0);
    const info = make("div");
    info.append(make("strong",title+" · ฿"+price),make("small",ids.length === gifts.length ?
      say("ครบ 15 รุ่น · 7 กระปุก + 8 แผง","All 15 varieties · 7 jars + 8 packs","全部15款 · 7罐 + 8板","全15種類 · 7瓶＋8パック", "全部15款 · 7罐 + 8板", "15종 · 7병 + 8팩", "15 loại · 7 lọ + 8 vỉ") :
      ids.map(nameOf).join(" + ") + (ids[0] >= 7 ? say(" · 2 แผง"," · 2 packs"," · 2板"," · 2パック", " · 2板", " · 2팩", " · 2 vỉ") : say(" · กระปุก"," · jars"," · 罐装"," · 小瓶", " · 罐裝", " · 병 타입", " · dạng lọ"))));
    const add = button(say("เพิ่มทั้งชุด","Add set","加入整组","セット追加", "加入整組", "세트 담기", "Thêm bộ"),() => {
      if (ids.some(i => qty[i] >= 99)) return;
      track("set_add",{set:bundles.findIndex(b => b[1] === ids)+1});
      ids.forEach(i => qty[i]++);
      save();
      render();
      review.focus({preventScroll:true});
      review.scrollIntoView({block:"start",behavior:"instant"});
    });
    bundleButtons.push({add,ids});
    box.append(info,add,shareButton(ids,title));
    sets.append(box);
  }
  const tags = new Map([
    [0,say("สมุนไพรไทย","Thai herbal","泰式草本","タイハーブ", "泰式草本", "태국 허브", "Thảo mộc Thái")],
    [4,say("หอมละมุน","Soft floral","淡雅花香","花の香り", "淡雅花香", "은은한 꽃향", "Hương hoa")],
    [8,say("คลาสสิก","Thai classic","经典款","定番", "經典款", "태국 클래식", "Cổ điển")],
    [9,say("เย็นชัด","Extra cool","清凉","清涼感", "清涼", "강한 청량감", "Mát mạnh")],
    [10,say("กลิ่นผลไม้","Citrus","果香","柑橘系", "果香", "시트러스", "Cam")],
    [14,say("เหมาะเป็นของฝาก","Gift pick","送礼推荐","ギフト向き", "送禮推薦", "선물 추천", "Gợi ý quà")]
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
    const message = [say("สนใจของฝากจาก House of Happiness", "Hello, I'd like to order souvenirs from House of Happiness.", "您好，我想订购 House of Happiness 的伴手礼。", "House of Happiness のおみやげを注文したいです。", "您好，我想訂購 House of Happiness 的伴手禮。", "안녕하세요. House of Happiness 기념품을 주문하고 싶습니다.", "Xin chào, tôi muốn đặt quà tại House of Happiness.")];
    lines.replaceChildren();
    gifts.forEach((card, i) => {
      const unit = card.closest(".packs") ? say("แผง 6 หลอด", "6-pack", "每板6支", "6本入り", "每板6支", "6개입", "vỉ 6 ống") : say("กระปุก", "jar", "罐", "小瓶", "罐", "병", "lọ");
      const name = card.querySelector("h3").textContent + " · " + card.querySelector("p").textContent + " (" + unit + ")";
      const [minus, plus] = card.querySelectorAll(".stepper button");
      minus.setAttribute("aria-label", say("ลด ", "Remove ", "减少 ", "減らす ", "減少 ", "줄이기 ", "Giảm ") + name);
      plus.setAttribute("aria-label", say("เพิ่ม ", "Add ", "增加 ", "増やす ", "增加 ", "추가 ", "Thêm ") + name);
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
      jars && (jars + say(" กระปุก", jars === 1 ? " jar" : " jars", "罐", "瓶", "罐","병"," lọ")),
      packs && (packs + say(" แผง", packs === 1 ? " pack" : " packs", "板", "パック", "板","팩"," vỉ"))
    ].filter(Boolean).join(" + ");
    const total = units + " · ฿" + sum;
    copyBox.hidden = !count;
    document.querySelector("#total").textContent = count ? say("ยอดประมาณ ", "Estimated total · ", "预计合计 · ", "概算合計 · ", "預計合計 · ", "예상 합계 · ", "Tạm tính · ") + total : say("กด + เพื่อเลือกสินค้า หรือทักสอบถามได้เลย", "Tap + to add an item or chat with us directly.", "点按 + 选购或直接咨询。", "＋で商品を追加するか、お問い合わせください。", "點按 + 選購或直接咨詢。", "+로 담거나 바로 문의하세요.", "Nhấn + để chọn hoặc nhắn tin cho chúng tôi.");
    bag.textContent = say("ดูตะกร้า", "View bag", "购物车", "カート", "購物車", "장바구니", "Giỏ hàng") + " · " + total + " →";
    bag.hidden = reviewing || !count;
    if (count) {
      message.push(say("ยอดประมาณ ", "Estimated total · ", "预计合计 · ", "概算合計 · ", "預計合計 · ", "예상 합계 · ", "Tạm tính · ") + total);
      message.push(say("รบกวนยืนยันราคา สินค้าที่มี และเวลารับให้หน่อย", "Please confirm availability, price and pickup time.", "请确认库存、价格及取货时间。", "在庫、価格、受取時間をご確認ください。", "請確認庫存、價格及取貨時間。", "재고와 가격, 수령 시간을 확인해 주세요.", "Vui lòng xác nhận hàng, giá và giờ nhận."));
    } else message[0] = say("ขอสอบถามเรื่องยาดมของฝากที่ House of Happiness", "Hello, which Thai inhalers are available at House of Happiness?", "您好，请问 House of Happiness 有哪些泰国鼻通？", "House of Happiness ではどのヤードムを購入できますか？", "您好，請問 House of Happiness 有哪些泰國鼻通？", "안녕하세요. 지금 구매 가능한 야돔이 궁금합니다.", "Xin chào, hiện có những loại ống hít nào?");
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
    const unit = i < 7 ? say("1 กระปุก","1 jar","1罐","1瓶", "1罐", "1병", "1 lọ") : say("1 แผง 6 หลอด","1 pack of 6","1板6支","6本入り", "1板6支", "6개입 1팩", "1 vỉ 6 ống");
    zoom.setAttribute("aria-label",say("ดูรายละเอียด","View details","查看详情","詳細を見る", "查看詳情", "상세 보기", "Xem chi tiết")+" · "+nameOf(i));
    zoom.addEventListener("click", () => {
      const copy = make("div",null,"detail-copy");
      copy.append(make("strong",unit + " · ฿" + priceOf(i)),make("p",card.querySelector(".profile").textContent));
      const each = card.querySelector(".pack-cost span");
      if (each) copy.append(make("small",each.textContent));
      viewer.querySelector(".detail-copy")?.remove();
      copy.append(make("p",background[i],"origin"), shareButton([i],nameOf(i)));
      art.after(copy);
      track("detail",{item:i+1});
      viewer.querySelector("#view-title").textContent =
        card.querySelector("h3").textContent + " · " + card.querySelector("p").textContent;
      art.style.setProperty("--tint", card.style.getPropertyValue("--tint"));
      art.replaceChildren(zoom.firstElementChild.cloneNode(true));
      viewer.showModal();
      viewer.scrollTop = 0;
    });
  });
  viewer.querySelector(".dismiss").setAttribute("aria-label",say("ปิด","Close","关闭","閉じる", "關閉", "닫기", "Đóng"));
  manual.setAttribute("aria-label",say("รายการสั่งซื้อ","Order","订单","注文内容", "訂單", "주문", "Đơn hàng"));
  viewer.querySelector(".dismiss").onclick = () => viewer.close();
  viewer.addEventListener("click", e => { if (e.target === viewer) viewer.close(); });
  new IntersectionObserver(([entry]) => {
    reviewing = entry.isIntersecting;
    bag.hidden = reviewing || !qty.some(Boolean);
  }, {threshold: 0, rootMargin: "0px 0px -72px 0px"}).observe(review);
  document.addEventListener("langchange", () => {
    document.documentElement.lang = locale;
    render();
  });
  render();
  openShare();
})();

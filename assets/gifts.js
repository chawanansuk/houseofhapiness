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
  const say = (th, en) => getLang() === "en" ? en : th;
  const normal = text => text.toLowerCase().replace(/[\s.·’'\-]+/g, "");
  const searchIndex = gifts.map(card => ["th","en"].map(lang =>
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
      say("พบ " + hits + " จาก " + gifts.length + " รุ่น", hits + " of " + gifts.length + " products") :
      say("ไม่พบสินค้า ลองเปลี่ยนคำค้นหรือล้างตัวกรอง", "No matches. Try another search or clear filters.");
    reset.disabled = !active;
    document.querySelector(".note").hidden = active;
    groups.forEach(({title,grid,jump}) => {
      const count = grid.querySelectorAll(".gift:not([hidden])").length;
      title.hidden = grid.hidden = jump.hidden = !count;
      const label = title.querySelector("span");
      label.textContent = label.dataset[getLang()].replace(/^\d+/, count).replace("1 varieties","1 variety");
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
      if (text === orderText) copyStatus.textContent = say("คัดลอกแล้ว", "Copied");
    } catch {
      if (text !== orderText) return;
      manual.hidden = false;
      manual.value = text;
      manual.focus();
      manual.select();
      copyStatus.textContent = say("เลือกข้อความแล้ว กดคัดลอกได้เลย", "Text selected. Choose Copy.");
    }
  };
  function adjust(i, delta) {
    qty[i] = Math.max(0, Math.min(99, qty[i] + delta));
    try { sessionStorage.setItem(key, JSON.stringify(qty)); } catch {}
    render();
  }

  function render() {
    const en = getLang() === "en";

    document.querySelectorAll("[data-th][data-en]").forEach(el => {
      el.textContent = el.dataset[en ? "en" : "th"];
    });
    filter();
    copyStatus.textContent = "";
    manual.hidden = true;
    let count = 0, sum = 0, packs = 0;
    const message = [say("สนใจของฝากจาก House of Happiness", "Hello, I'd like to order souvenirs from House of Happiness.")];
    lines.replaceChildren();
    gifts.forEach((card, i) => {
      const unit = card.closest(".packs") ? say("แผง 6 หลอด", "6-pack") : say("กระปุก", "jar");
      const name = card.querySelector("h3").textContent + " · " + card.querySelector("p").textContent + " (" + unit + ")";
      const [minus, plus] = card.querySelectorAll(".stepper button");
      minus.setAttribute("aria-label", say("ลด ", "Remove ") + name);
      plus.setAttribute("aria-label", say("เพิ่ม ", "Add ") + name);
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
      jars && (jars + say(" กระปุก", jars === 1 ? " jar" : " jars")),
      packs && (packs + say(" แผง", packs === 1 ? " pack" : " packs"))
    ].filter(Boolean).join(" + ");
    const total = units + " · ฿" + sum;
    copyBox.hidden = !count;
    document.querySelector("#total").textContent = count ? say("ยอดประมาณ ", "Estimated total · ") + total : say("กด + เพื่อเลือกสินค้า หรือทักสอบถามได้เลย", "Tap + to add an item or chat with us directly.");
    bag.textContent = say("ดูตะกร้า", "View bag") + " · " + total + " →";
    bag.hidden = reviewing || !count;
    if (count) {
      message.push(say("ยอดประมาณ ", "Estimated total · ") + total);
      message.push(say("รบกวนยืนยันราคา สินค้าที่มี และเวลารับให้หน่อย", "Please confirm availability, price and pickup time."));
    } else message[0] = say("ขอสอบถามเรื่องยาดมของฝากที่ House of Happiness", "Hello, which Thai inhalers are available at House of Happiness?");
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
    zoom.addEventListener("click", () => {
      viewer.querySelector("#view-title").textContent =
        card.querySelector("h3").textContent + " · " + card.querySelector("p").textContent;
      art.style.setProperty("--tint", card.style.getPropertyValue("--tint"));
      art.replaceChildren(zoom.firstElementChild.cloneNode(true));
      viewer.showModal();
    });
  });
  viewer.querySelector(".dismiss").onclick = () => viewer.close();
  viewer.addEventListener("click", e => { if (e.target === viewer) viewer.close(); });
  new IntersectionObserver(([entry]) => {
    reviewing = entry.isIntersecting;
    bag.hidden = reviewing || !qty.some(Boolean);
  }, {threshold: 0, rootMargin: "0px 0px -72px 0px"}).observe(review);
  document.addEventListener("langchange", render);
  render();
})();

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

  function render() {
    const en = getLang() === "en";
    const say = (th, eng) => en ? eng : th;
    document.querySelectorAll("[data-th][data-en]").forEach(el => {
      el.textContent = el.dataset[en ? "en" : "th"];
    });
    let count = 0, sum = 0;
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
      if (!qty[i]) return;
      count += qty[i];
      const subtotal = qty[i] * Number(card.dataset.price);
      sum += subtotal;
      const item = name + " × " + qty[i];
      message.push(item + " = ฿" + subtotal);
      const row = document.createElement("li");
      row.textContent = item;
      const price = document.createElement("b");
      price.textContent = "฿" + subtotal;
      row.append(price);
      lines.append(row);
    });
    const total = count + say(" ชิ้น", count === 1 ? " item" : " items") + " · ฿" + sum;
    document.querySelector("#total").textContent = count ? say("ยอดประมาณ ", "Estimated total · ") + total : say("กด + เพื่อเลือกสินค้า หรือทักสอบถามได้เลย", "Tap + to add an item or chat with us directly.");
    bag.textContent = say("ตรวจรายการ", "Review bag") + "  ·  " + total + "  →";
    bag.hidden = reviewing || !count;
    if (count) {
      message.push(say("ยอดประมาณ ", "Estimated total · ") + total);
      message.push(say("รบกวนยืนยันราคา สินค้าที่มี และเวลารับให้หน่อย", "Please confirm availability, price and pickup time."));
    } else message[0] = say("ขอสอบถามเรื่องยาดมของฝากที่ House of Happiness", "Hello, which Thai inhalers are available at House of Happiness?");
    const msg = encodeURIComponent(message.join("\n"));
    document.querySelector("#lineChat").href = "https://line.me/R/oaMessage/@060hvzok/?" + msg;
    document.querySelector("#waChat").href = "https://wa.me/66994419465?text=" + msg;
  }
  gifts.forEach((card, i) => card.querySelectorAll(".stepper button").forEach((btn, j) => {
    btn.addEventListener("click", () => {
      qty[i] += j ? 1 : -1;
      try { sessionStorage.setItem(key, JSON.stringify(qty)); } catch {}
      render();
    });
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
  }, {threshold: 0.25}).observe(review);
  document.addEventListener("langchange", render);
  render();
})();

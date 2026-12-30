(() => {
  "use strict";
  const deck = document.querySelector(".deck");
  const embedded = parent !== window;
  const photos = deck.hasAttribute("data-photos");
  const reader = document.createElement("div");
  reader.className = "reader";
  reader.innerHTML = `
    <div class="screen"></div>
    <nav aria-label="スライド操作">
      <button id="prev" type="button" aria-label="前のページ">←</button>
      <output id="page-count" aria-live="polite"></output>
      <button id="next" type="button" aria-label="次のページ">→</button>
      <button id="zoom" type="button">拡大</button>
      <button id="fullscreen" type="button">全画面</button>
    </nav>`;
  const screen = reader.querySelector(".screen");
  const nav = reader.querySelector("nav");
  const [prev, next, zoom, full] = nav.querySelectorAll("button");
  const count = nav.querySelector("output");
  nav.hidden = embedded;
  deck.replaceWith(reader);
  // Clip the unscaled layout box so zooming never scrolls past the page edge.
  const paper = document.createElement("div");
  paper.className = "paper";
  screen.append(paper);
  paper.append(deck);
  let slides = [...deck.querySelectorAll(":scope > .slide")];
  let page = 0;
  let zoomed = false;
  let wide = false;
  let photoKey = "";

  function fit() {
    const w = screen.clientWidth, h = screen.clientHeight;
    const scale = Math.min(w / 1280, h / 720) * (zoomed ? 2 : 1);
    deck.style.transform = "scale(" + scale + ")";
    paper.style.width = 1280 * scale + "px";
    paper.style.height = 720 * scale + "px";
    paper.style.left = Math.max(0, (w - 1280 * scale) / 2) + "px";
    paper.style.top = Math.max(0, (h - 720 * scale) / 2) + "px";
  }

  function setZoom(value) {
    zoomed = value;
    reader.classList.toggle("zoomed", value);
    zoom.textContent = value ? "元に戻す" : "拡大";
    fit();
    screen.scrollTo(0, 0);
  }

  function show(index) {
    page = Math.max(0, Math.min(slides.length - 1, index));
    slides.forEach((slide, i) => { slide.hidden = i !== page; });
    prev.disabled = page === 0;
    next.disabled = page >= slides.length - 1;
    count.textContent = slides.length ? (page + 1) + " / " + slides.length : "0 / 0";
    setZoom(false);
  }

  // The gallery resolves IDs on each snapshot. Never interpret captions or URLs as HTML.
  function setPhotos(items) {
    const key = JSON.stringify(items);
    if (key === photoKey) return;
    photoKey = key;
    slides = items.map(item => {
      const slide = document.createElement("section");
      slide.className = "slide";
      const img = new Image();
      img.alt = item.title || "";
      img.loading = "lazy";
      img.referrerPolicy = "no-referrer";
      const missing = () => { slide.textContent = "元の画像を表示できません"; };
      if (item.url) {
        img.onerror = missing;
        img.src = item.url;
        slide.append(img);
      } else missing();
      return slide;
    });
    deck.replaceChildren(...slides);
    if (!slides.length) deck.textContent = "表示できる画像がありません。";
    show(page);
  }

  function setWide(value) {
    wide = value;
    document.body.classList.toggle("wide", wide);
    full.textContent = wide ? "戻る" : "全画面";
    full.setAttribute("aria-pressed", String(wide));
    setZoom(false);
  }
  async function toggleWide() {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
      return;
    }
    if (!wide && document.fullscreenEnabled) {
      try {
        await document.documentElement.requestFullscreen();
        return;
      } catch { /* Use the gallery's viewport on browsers without iframe fullscreen. */ }
    }
    setWide(!wide);
    if (embedded) parent.postMessage({type: "deck-wide", wide}, "*");
  }
  document.addEventListener("fullscreenchange", () => setWide(Boolean(document.fullscreenElement)));
  prev.onclick = () => show(page - 1);
  next.onclick = () => show(page + 1);
  zoom.onclick = () => setZoom(!zoomed);
  full.onclick = toggleWide;
  document.addEventListener("keydown", event => {
    if (event.altKey || event.metaKey || event.ctrlKey || nav.hidden) return;
    switch (event.key) {
      case "ArrowLeft": case "PageUp": show(page - 1); break;
      case "ArrowRight": case "PageDown": show(page + 1); break;
      case "Home": show(0); break;
      case "End": show(slides.length - 1); break;
      case "Escape":
        if (zoomed) setZoom(false);
        else if (wide) toggleWide();
        else if (embedded) parent.postMessage({type: "gallery-close"}, "*");
        break;
      default: return;
    }
    event.preventDefault();
  });

  let start;
  screen.addEventListener("touchstart", e => {
    start = !zoomed && e.touches.length === 1 ? e.touches[0] : null;
  }, {passive:true});
  screen.addEventListener("touchcancel", () => { start = null; });
  screen.addEventListener("touchend", e => {
    if (!start || e.touches.length) return;
    const end = e.changedTouches[0];
    let dx = end.clientX - start.clientX, dy = end.clientY - start.clientY;
    start = null;
    if (wide && innerWidth < innerHeight) [dx, dy] = [dy, -dx];
    if (Math.abs(dx) >= 35 && Math.abs(dx) > Math.abs(dy) * 1.4) show(page + (dx < 0 ? 1 : -1));
  }, {passive:true});
  window.addEventListener("resize", fit);
  if (window.ResizeObserver) new ResizeObserver(fit).observe(screen);
  show(0);

  if (embedded) {
    window.addEventListener("message", e => {
      if (e.source !== parent || e.data?.type !== "deck-view") return;
      nav.hidden = !e.data.open;
      if (photos && Array.isArray(e.data.photos)) setPhotos(e.data.photos);
      if (nav.hidden) {
        setWide(false);
        show(0);
      }
      fit();
    });
    parent.postMessage({type:"deck-ready"}, "*");
  }
})();

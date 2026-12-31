// Only load HTML from this gallery's own tools/<slug>/ or slide-decks/<slug>/ directory.
// Store a relative URL so the same document works on Vercel and GitHub Pages.
export const firstTool = Object.freeze({
  id: "tool-enneagram",
  type: "app",
  title: "MBTI × エニアグラム早見図",
  tags: ["エニアグラム", "MBTI", "ツール", "早見図"],
  appUrl: "tools/enneagram/"
});

export const firstSlide = Object.freeze({
  id: "slide-horney",
  type: "app",
  title: "エニアグラムの追従型・主張型・遊離型を見分ける",
  tags: ["スライド", "エニアグラム", "ホーナイ", "追従", "主張", "遊離", "MBTI"],
  appUrl: "slide-decks/horney/"
});
export const enneagramCheck = Object.freeze({
  id: "tool-enneagram-check",
  type: "app",
  title: "エニアグラム簡易判定",
  tags: ["エニアグラム", "ツール", "簡易判定", "ホーナイ", "ハーモニック", "MBTI"],
  appUrl: "tools/enneagram-check/"
});
export const enneagramAtlas = Object.freeze({
  id: "tool-enneagram-atlas",
  type: "app",
  title: "丸わかりエニアグラム大辞典",
  tags: ["エニアグラム", "ツール", "丸わかりエニアグラム大辞典", "3分類", "センター", "ホーナイ", "ハーモニック", "ハーモニクス", "ポジション", "対象関係"],
  appUrl: "tools/enneagram-atlas/"
});
export const builtIns = [firstTool, firstSlide, enneagramCheck, enneagramAtlas];
const publishedAt = {
  [firstTool.id]: "2026-12-29T10:45:00Z",
  [firstSlide.id]: "2026-12-30T07:30:00Z",
  [enneagramCheck.id]: "2026-12-31T00:30:00Z",
  [enneagramAtlas.id]: "2026-12-31T03:45:00Z"
};
export const photoPath = "slide-decks/photos/";

export const toolPath = (input, base) => localPath("tools/", input, base);
export const slidePath = (input, base) => localPath("slide-decks/", input, base);

function localPath(directory, input, base = document.baseURI) {
  if (typeof input !== "string" || !input.trim()) return "";
  try {
    const root = new URL("./" + directory, base);
    const url = new URL(input.trim(), base);
    if (!url.href.startsWith(root.href) || url.username || url.password) return "";
    const match = /^([a-z0-9][a-z0-9_-]{0,63})(?:\/(?:index\.html)?)?$/i.exec(url.href.slice(root.href.length));
    return match ? directory + match[1] + "/" : "";
  } catch {
    return "";
  }
}

// Older gallery records take precedence over the built-in entry. Update the
// original title in the view only, preserving custom names, tags and ordering.
function displayAtlasTitle(item) {
  const previous = "エニアグラム3分類図鑑";
  if (item.type !== "app" || item.title !== previous || toolPath(item.appUrl) !== enneagramAtlas.appUrl) return item;
  const tags = Array.isArray(item.tags) ? item.tags : [];
  return { ...item, title: enneagramAtlas.title,
    tags: [...new Set([...tags.map(tag => tag === previous ? enneagramAtlas.title : tag), enneagramAtlas.title, "3分類"])] };
}

// Show built-ins before the first admin visit. Never overwrite an edit or a removal.
export function galleryEntries(records) {
  const pending = builtIns.filter(entry => !records.some(item => item.id === entry.id ||
    (item.type === "app" && (toolPath(item.appUrl) || slidePath(item.appUrl)) === entry.appUrl)));
  const entries = records.filter(item => item.type !== "app" || !item.removed).map(displayAtlasTitle);
  for (const item of pending) {
    const date = publishedAt[item.id];
    entries.push({ ...item, createdAt: { seconds: Date.parse(date) / 1000 } });
  }
  return { entries, pending };
}

export function toolMarkup(item, escapeHtml) {
  const slide = slidePath(item.appUrl);
  const path = slide || toolPath(item.appUrl);
  if (!path) return '<p class="empty-message">資料のURLを確認してください。</p>';
  const title = escapeHtml(item.title || (slide ? "スライド" : "ツール"));
  const action = slide ? "スライドを見る" : "操作する";
  const href = slide === photoPath ? "?slide=" + encodeURIComponent("photos." + item.id) : path;
  // Refresh only the embedded document. Shared links and saved URLs stay canonical.
  const frameSrc = path === enneagramAtlas.appUrl ? path + "?v=b2c4637907" : path;
  return `
    <div class="tool-stage">
      <iframe class="tool-frame" src="${frameSrc}" title="${title}" sandbox="allow-scripts" ${slide ? "allowfullscreen" : ""}
        loading="lazy" referrerpolicy="no-referrer" inert tabindex="-1"></iframe>
      <button type="button" class="tool-start" aria-label="${title}を${slide ? "見る" : action}"><span>${action}</span></button>
    </div>
    <div class="tool-bar">
      <strong>${title}</strong>
      <a href="${href}" target="_blank" rel="noopener noreferrer">別タブで開く</a>
      <button class="tool-close" type="button">一覧に戻す</button>
    </div>`;
}

// A small card shows the live page at thumbnail scale. Expanding reuses the
// same iframe, so the tool runs inside the list without resizing other cards.
export function connectTools(gallery, toolbar, setToolbarVisible, getMaterials) {
  let active = null;
  let restoreToolbar = false;
  let initialTool = new URL(location.href).searchParams.get("tool");
  let initialSlide = new URL(location.href).searchParams.get("slide");

  // Keep all cards available to filters and the slideshow. Fetch nearby images once.
  const images = window.IntersectionObserver && new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      if (isIntersecting && target.isConnected) loadImage(target);
    }
  }, { rootMargin: "480px", scrollMargin: "320px" });

  function loadImage(image) {
    if (!image.hasAttribute("data-src")) return;
    images?.unobserve(image);
    image.src = image.dataset.src;
    image.removeAttribute("data-src");
  }

  window.addEventListener("beforeprint", () => {
    gallery.querySelectorAll(".image-wrap img[data-src]").forEach(loadImage);
  });

  function syncDeck(card) {
    if (!card.classList.contains("slide-card")) return;
    const frame = card.querySelector("iframe");
    const message = { type: "deck-view", open: card === active };
    if (frame.getAttribute("src") === photoPath) {
      const items = new Map(getMaterials().map(item => [item.id, item]));
      const ids = items.get(card.dataset.materialId)?.slideIds;
      message.photos = (Array.isArray(ids) ? ids : []).map(id => {
        const item = items.get(id);
        return { url: item?.imageUrl, title: item?.title };
      });
    }
    frame.contentWindow?.postMessage(message, "*");
  }

  function wideMode(value) {
    active?.classList.toggle("deck-wide", value);
    document.body.classList.toggle("gallery-wide", value);
  }

  const resize = window.ResizeObserver && new ResizeObserver(entries => {
    for (const { target, contentRect } of entries) {
      target.style.setProperty("--preview-scale", contentRect.width / 1280);
    }
  });

  function collapse(focus = true) {
    if (!active) return;
    const card = active;
    wideMode(false);
    active = null;
    syncDeck(card);
    card.classList.remove("tool-open");
    const frame = card.querySelector("iframe");
    frame.setAttribute("inert", "");
    frame.tabIndex = -1;
    if (restoreToolbar) setToolbarVisible(true);
    if (focus) {
      card.querySelector(".tool-start").focus({ preventScroll: true });
      card.scrollIntoView({ block: "center" });
    }
  }

  function expand(card) {
    collapse(false);
    const slideshow = document.getElementById("slideshowToggle");
    if (slideshow.getAttribute("aria-pressed") === "true") slideshow.click();
    active = card;
    restoreToolbar = !toolbar.hidden;
    setToolbarVisible(false);
    card.classList.add("tool-open");
    const frame = card.querySelector("iframe");
    frame.removeAttribute("inert");
    frame.tabIndex = 0;
    frame.loading = "eager";
    frame.contentWindow?.postMessage({ type: "gallery-measure" }, "*");
    syncDeck(card);
    if (card.classList.contains("slide-card")) frame.focus({ preventScroll: true });
    else card.querySelector(".tool-close").focus({ preventScroll: true });
    card.scrollIntoView({ block: "start" });
  }

  gallery.addEventListener("click", event => {
    if (event.target.closest(".tool-start")) expand(event.target.closest(".tool-card"));
    if (event.target.closest(".tool-close")) collapse();
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && active && !document.querySelector("dialog[open]") && toolbar.hidden) collapse();
  });
  window.addEventListener("message", event => {
    if (event.data?.type === "deck-ready") {
      const frame = [...gallery.querySelectorAll(".slide-card iframe")].find(f => f.contentWindow === event.source);
      if (frame) syncDeck(frame.closest(".slide-card"));
      return;
    }
    // Sandboxed documents have an opaque origin. Only accept sizing/close
    // messages from the exact active window, never HTML or navigation commands.
    if (!active || event.source !== active.querySelector("iframe").contentWindow) return;
    if (event.data?.type === "deck-wide" && active.classList.contains("slide-card")) {
      wideMode(event.data.wide === true);
      return;
    }
    if (event.data?.type === "gallery-close") collapse();
    if (event.data?.type === "gallery-height" && Number.isFinite(event.data.height)) {
      active.style.setProperty("--tool-height", Math.min(2400, Math.max(280, event.data.height)) + "px");
    }
  });

  // Keep the active browsing context attached during a Firestore snapshot.
  // Moving an iframe through innerHTML would reset the user's current selection.
  return function render(html) {
    resize?.disconnect();
    images?.disconnect();
    const template = document.createElement("template");
    template.innerHTML = html;
    // The template is inert. Leave src intact on browsers without an observer.
    if (images) {
      for (const image of template.content.querySelectorAll(".image-wrap img[src]")) {
        image.dataset.src = image.getAttribute("src");
        image.removeAttribute("src");
      }
    }
    if (active) {
      const replacement = [...template.content.querySelectorAll(".tool-card")].find(card =>
        card.dataset.materialId === active.dataset.materialId &&
        card.querySelector("iframe")?.getAttribute("src") === active.querySelector("iframe").getAttribute("src"));
      if (replacement) {
        for (const child of [...gallery.childNodes]) if (child !== active) child.remove();
        active.draggable = replacement.draggable;
        active.querySelector("iframe").title = replacement.querySelector("iframe").title;
        active.querySelector(".tool-start").replaceWith(replacement.querySelector(".tool-start"));
        active.querySelector(".tool-bar").replaceWith(replacement.querySelector(".tool-bar"));
        active.querySelector(".card-details").replaceWith(replacement.querySelector(".card-details"));
        while (replacement.previousSibling) gallery.insertBefore(template.content.firstChild, active);
        replacement.remove();
        gallery.append(template.content);
      } else {
        collapse(false);
      }
    }
    if (!active) {
      gallery.textContent = "";
      gallery.appendChild(template.content);
    }
    if (images) {
      for (const image of gallery.querySelectorAll(".image-wrap img[data-src]")) images.observe(image);
    }
    for (const stage of gallery.querySelectorAll(".tool-stage")) {
      if (resize) resize.observe(stage);
      else stage.style.setProperty("--preview-scale", stage.clientWidth / 1280);
      const card = stage.closest(".tool-card");
      const path = stage.querySelector("iframe").getAttribute("src").split("?")[0];
      const key = path === photoPath ? "photos." + card.dataset.materialId : path.split("/")[1];
      if (card === active) syncDeck(card);
      if ((initialTool && path === "tools/" + initialTool + "/") ||
          (initialSlide && card.classList.contains("slide-card") && key === initialSlide)) {
        initialSlide = null;
        initialTool = null;
        const url = new URL(location.href);
        url.searchParams.delete("tool");
        url.searchParams.delete("slide");
        history.replaceState({}, "", url);
        expand(card);
      }
    }
  };
}

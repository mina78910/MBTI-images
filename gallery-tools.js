// Only load published HTML under this gallery's own tools/<slug>/ directory.
// Store a relative URL so the same document works on Vercel and GitHub Pages.
export const firstTool = Object.freeze({
  id: "tool-enneagram",
  type: "app",
  title: "MBTI × エニアグラム早見図",
  tags: ["エニアグラム", "MBTI", "ツール", "早見図"],
  appUrl: "tools/enneagram/"
});

export function toolPath(input, base = document.baseURI) {
  if (typeof input !== "string" || !input.trim()) return "";
  try {
    const root = new URL("./tools/", base);
    const url = new URL(input.trim(), base);
    if (!url.href.startsWith(root.href) || url.username || url.password) return "";
    const match = /^([a-z0-9][a-z0-9_-]{0,63})(?:\/(?:index\.html)?)?$/i.exec(url.href.slice(root.href.length));
    return match ? "tools/" + match[1] + "/" : "";
  } catch {
    return "";
  }
}

// The shipped card works before the first administrator visit. Firestore wins
// thereafter, including edits and intentional removal. Never mutate image data.
export function galleryEntries(records) {
  const registered = records.some(item => item.id === firstTool.id ||
    (item.type === "app" && toolPath(item.appUrl) === firstTool.appUrl));
  const entries = records.filter(item => item.type !== "app" || !item.removed);
  if (!registered) {
    entries.push({ ...firstTool, createdAt: { seconds: Date.parse("2026-12-29T10:45:00Z") / 1000 } });
  }
  return { entries, needsRegistration: !registered };
}

export function toolMarkup(item, escapeHtml) {
  const path = toolPath(item.appUrl);
  if (!path) return '<p class="empty-message">ツールのURLを確認してください。</p>';
  const title = escapeHtml(item.title || "ツール");
  return `
    <div class="tool-stage">
      <iframe class="tool-frame" src="${path}" title="${title}" sandbox="allow-scripts"
        loading="lazy" referrerpolicy="no-referrer" inert tabindex="-1"></iframe>
      <button type="button" class="tool-start" aria-label="${title}を操作する"><span>操作する</span></button>
    </div>
    <div class="tool-bar">
      <strong>${title}</strong>
      <a href="${path}" target="_blank" rel="noopener noreferrer">別タブで開く</a>
      <button class="tool-close" type="button">一覧に戻す</button>
    </div>`;
}

// A small card shows the live page at thumbnail scale. Expanding reuses the
// same iframe, so the tool runs inside the list without resizing other cards.
export function connectTools(gallery, toolbar, setToolbarVisible) {
  let active = null;
  let restoreToolbar = false;
  let initialTool = new URL(location.href).searchParams.get("tool");
  const resize = window.ResizeObserver && new ResizeObserver(entries => {
    for (const { target, contentRect } of entries) {
      target.style.setProperty("--preview-scale", contentRect.width / 1280);
    }
  });

  function collapse(focus = true) {
    if (!active) return;
    const card = active;
    active = null;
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
    card.querySelector(".tool-close").focus({ preventScroll: true });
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
    // Sandboxed documents have an opaque origin. Only accept sizing/close
    // messages from the exact active window, never HTML or navigation commands.
    if (!active || event.source !== active.querySelector("iframe").contentWindow) return;
    if (event.data?.type === "gallery-close") collapse();
    if (event.data?.type === "gallery-height" && Number.isFinite(event.data.height)) {
      active.style.setProperty("--tool-height", Math.min(2400, Math.max(280, event.data.height)) + "px");
    }
  });

  // Keep the active browsing context attached during a Firestore snapshot.
  // Moving an iframe through innerHTML would reset the user's current selection.
  return function render(html) {
    resize?.disconnect();
    if (active) {
      const template = document.createElement("template");
      template.innerHTML = html;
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
        gallery.innerHTML = html;
      }
    } else {
      gallery.innerHTML = html;
    }
    for (const stage of gallery.querySelectorAll(".tool-stage")) {
      if (resize) resize.observe(stage);
      else stage.style.setProperty("--preview-scale", stage.clientWidth / 1280);
      const card = stage.closest(".tool-card");
      if (initialTool && stage.querySelector("iframe").getAttribute("src") === "tools/" + initialTool + "/") {
        initialTool = null;
        const url = new URL(location.href);
        url.searchParams.delete("tool");
        history.replaceState({}, "", url);
        expand(card);
      }
    }
  };
}

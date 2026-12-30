const photos = "slide-decks/photos/";

export function createSlidePicker({ getMaterials, save, canonicalTagName, slidePath }) {
  const dialog = document.createElement("dialog");
  dialog.className = "slide-picker";
  dialog.setAttribute("aria-labelledby", "slideHeading");
  dialog.innerHTML = `
    <form>
      <h2 id="slideHeading"></h2>
      <fieldset>
        <label>タイトル<input name="deckName" class="tag-input" required maxlength="100" autofocus></label>
        <label>タグ（読点・カンマ区切り）<input name="tags" class="tag-input" placeholder="スライド、エニアグラム"></label>
        <label>形式<select name="kind" class="sort-select">
          <option value="images">画像集から選択</option>
          <option value="html">公開済みのHTML</option>
        </select></label>
        <label class="deck-path">スライドのURL
          <input class="tag-input" name="path" placeholder="slide-decks/horney/" autocomplete="off">
          <small>画像集の slide-decks フォルダ内に公開したページを指定してください。</small>
        </label>
        <div class="deck-images">
          <div>
            <label>画像を2枚以上選択
              <input type="search" name="filter" placeholder="タイトル・タグで検索">
            </label>
            <div class="deck-options"></div>
          </div>
          <div>
            <strong role="status"></strong>
            <small>最初の画像が表紙になります。元の画像は画像集に残ります。</small>
            <ol></ol>
          </div>
        </div>
      </fieldset>
      <footer>
        <div role="alert"></div>
        <button type="button" class="auth-button">キャンセル</button>
        <button type="submit" class="sort-save-button">保存</button>
      </footer>
    </form>`;
  document.body.append(dialog);
  const find = selector => dialog.querySelector(selector);
  const form = find("form");
  const { deckName, tags, kind, path, filter } = form.elements;
  const alert = find("[role=alert]");
  const options = find(".deck-options");
  const order = find("ol");
  const submit = find('[type="submit"]');
  let session, images, selected;

  function setMode() {
    const html = kind.value === "html";
    find(".deck-images").hidden = html;
    find(".deck-path").hidden = !html;
    path.required = html;
    alert.textContent = "";
  }

  const getImages = () => new Map(getMaterials()
    .filter(item => item.type !== "app" && item.imageUrl)
    .map(item => [item.id, { ...item }]));

  function thumbnail(el, item) {
    const name = document.createElement("span");
    name.textContent = item ? item.title || item.originalFileName || "無題の画像" : "画像が見つかりません";
    const img = document.createElement("img");
    img.alt = "";
    img.loading = "lazy";
    if (item) img.src = item.imageUrl;
    el.append(img, name);
  }

  function renderOrder() {
    order.replaceChildren();
    find("[role=status]").textContent = "表示順（" + selected.length + "枚）";
    alert.textContent = "";
    selected.forEach((id, i) => {
      const row = document.createElement("li");
      row.append(String(i + 1));
      thumbnail(row, images.get(id));
      for (const [delta, symbol, label] of [[-1, "↑", "前へ"], [1, "↓", "後ろへ"], [0, "×", "外す"]]) {
        const button = document.createElement("button");
        button.type = "button";
        button.textContent = symbol;
        button.setAttribute("aria-label", (i + 1) + "枚目を" + label);
        button.disabled = i + delta < 0 || i + delta >= selected.length;
        button.onclick = () => {
          selected.splice(i, 1);
          if (delta) selected.splice(i + delta, 0, id);
          else if (images.has(id)) images.get(id).checkbox.checked = false;
          renderOrder();
          const target = order.children[Math.min(i + delta, selected.length - 1)];
          const next = target?.querySelectorAll("button")[delta + 1];
          (next && !next.disabled ? next : target?.querySelector("button:enabled") || filter).focus();
        };
        row.append(button);
      }
      order.append(row);
    });
  }

  function populate() {
    options.replaceChildren();
    for (const [id, item] of images) {
      const label = document.createElement("label");
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = selected.includes(id);
      checkbox.onchange = () => {
        if (checkbox.checked) selected.push(id);
        else selected = selected.filter(value => value !== id);
        renderOrder();
      };
      label.append(checkbox);
      thumbnail(label, item);
      options.append(label);
      item.checkbox = checkbox;
      item.label = label;
      item.keywords = [item.title, item.originalFileName, ...(Array.isArray(item.tags) ? item.tags : [])].join(" ").toLowerCase();
    }
    const empty = document.createElement("small");
    empty.textContent = images.size ? "一致する画像がありません。" : "先に「画像を追加」から画像を登録してください。";
    options.append(empty);
    filter.oninput = () => {
      const terms = filter.value.trim().toLowerCase().split(/\s+/);
      let count = 0;
      for (const item of images.values()) {
        item.label.hidden = !terms.every(term => item.keywords.includes(term));
        if (!item.label.hidden) count++;
      }
      empty.hidden = count > 0;
    };
    filter.oninput();
    renderOrder();
  }

  function busy(value) {
    find("fieldset").disabled = submit.disabled = value;
    submit.textContent = value ? "保存中…" : "保存";
  }

  function open(item = null) {
    if (dialog.open) return;
    session = { id: item?.id || null };
    form.reset();
    busy(false);
    find("h2").textContent = item ? "スライドを編集" : "スライドを追加";
    deckName.value = item?.title || "";
    tags.value = item?.tags?.join("、") ?? "スライド";
    kind.value = item && slidePath(item.appUrl) !== photos ? "html" : "images";
    kind.disabled = !!item;
    path.value = kind.value === "html" ? item.appUrl : "";
    images = getImages();
    selected = Array.from(new Set(item?.slideIds || []));
    if (!item || kind.value === "images") populate();
    setMode();
    dialog.showModal();
    dialog.scrollTop = options.scrollTop = order.scrollTop = 0;
  }

  function close() {
    session = null;
    if (dialog.open) dialog.close();
  }

  kind.onchange = setMode;
  find(".auth-button").onclick = close;
  filter.onkeydown = event => {
    if (event.key === "Enter" && !event.isComposing) event.preventDefault();
  };
  form.onsubmit = async event => {
    event.preventDefault();
    if (!dialog.open || submit.disabled) return;
    const current = session;
    const title = deckName.value.trim();
    const html = kind.value === "html";
    const appUrl = html ? slidePath(path.value.trim()) : photos;
    const slideIds = html ? [] : [...selected];
    const submitted = tags.value.split(/[,、，]/).map(canonicalTagName).filter(Boolean);
    const tagList = [...new Map(submitted.map(tag => [tag.toLowerCase(), tag])).values()];
    if (!title) return alert.textContent = "タイトルを入力してください。";
    if (html && (!appUrl || appUrl === photos)) return alert.textContent = "公開済みのスライドのURLを指定してください。";
    if (!html) {
      if (slideIds.length < 2) return alert.textContent = "画像を2枚以上選んでください。";
      const latest = getImages();
      if (slideIds.some(id => !latest.has(id))) return alert.textContent = "一覧からなくなった画像を外してください。";
    }
    busy(true);
    alert.textContent = "";
    try {
      if (html) {
        const response = await fetch(appUrl, { method: "HEAD", cache: "no-store", mode: "same-origin" });
        if (!response.ok || slidePath(response.url) !== appUrl || !response.headers.get("content-type")?.startsWith("text/html")) {
          throw new Error("公開済みのHTMLが見つかりません。URLを確認してください。");
        }
      }
      if (!dialog.open || session !== current) return;
      await save(current.id, { title, tags: tagList, appUrl, slideIds });
      if (session === current) close();
    } catch (error) {
      if (session === current) alert.textContent = /[ぁ-んァ-ン一-龠]/.test(error?.message) ? error.message : "保存できませんでした。URL、通信状態と管理者権限を確認してください。";
    } finally {
      if (session === current) busy(false);
    }
  };
  return { open, close, isOpen: () => dialog.open };
}

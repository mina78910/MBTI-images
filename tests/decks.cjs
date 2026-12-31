// Run node tests/decks.cjs with the repository served on localhost:8000.
// Only local files and in-memory Firebase doubles are reachable in this test.
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const base = "http://127.0.0.1:8000/";
const html = readFileSync(path.join(__dirname, "../index.html"), "utf8");

async function gallery(browser, mobile, admin = false) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1280, height: 800 },
    isMobile: mobile, hasTouch: mobile
  });
  page.setDefaultTimeout(4500);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.route("**/*", route => {
    const url = route.request().url();
    if (url.startsWith(base)) return route.continue();
    if (!url.startsWith("https://www.gstatic.com/firebasejs/")) return route.abort();
    const names = html.split("\n").find(line => line.includes(url)).match(/\{([^}]+)\}/)[1];
    const uid = admin ? html.match(/const ADMIN_UID = "([^"]+)"/)[1] : null;
    const methods = {
      GoogleAuthProvider: "class GoogleAuthProvider {}",
      onAuthStateChanged: `function onAuthStateChanged(_, cb) { window.changeUser = cb; cb(${JSON.stringify(uid ? {uid} : null)}); }`,
      onSnapshot: `function onSnapshot(_, cb) {
        window.data = Object.fromEntries(["blue", "orange", "green"].map(id =>
          [id, {title: id, imageUrl: location.origin + "/slide-decks/horney/" + id + ".webp"}]));
        window.refresh = () => cb({docs: Object.entries(window.data).map(([id, record]) =>
          ({id, data: () => record}))});
        window.refresh();
      }`,
      doc: "function doc(_, collection, id) { return {id}; }",
      runTransaction: `async function runTransaction(_, body) {
        await body({get: async ref => ({exists: () => !!window.data[ref.id], data: () => window.data[ref.id]}),
          update: (ref, patch) => { Object.assign(window.data[ref.id], patch); },
          set: (ref, value) => {window.data[ref.id] = value;}});
        window.refresh();
      }`,
      addDoc: `async function addDoc(_, value) {
        window.data.created = value; window.refresh(); return {id:"created"};
      }`,
      updateDoc: `async function updateDoc({id}, value) {
        Object.assign(window.data[id], value); window.refresh();
      }`
    };
    const body = names.split(",").map(s => s.trim())
      .map(n => "export " + (methods[n] || `function ${n}() {return {};}`)).join("\n");
    return route.fulfill({contentType: "application/javascript", body});
  });
  await page.goto(base);
  await page.locator(".slide-card").first().waitFor();
  return {page, errors};
}

async function checkNumber(frame, number, size = 8) {
  await frame.locator("#page-count").filter({hasText: new RegExp(`^${number} *\/ *${size}$`)}).waitFor();
  assert.equal(await frame.locator(".slide:visible").count(), 1);
  assert(await frame.locator(".slide").nth(number - 1).isVisible());
}

async function swipe(page, frame) {
  const session = await page.context().newCDPSession(page);
  const {x, y, width, height} = await frame.locator(".slide:visible").boundingBox();
  for (const ratio of [0.8, 0.6, 0.4, 0.2, 0]) {
    await session.send("Input.dispatchTouchEvent", {
      type: ratio === 0.8 ? "touchStart" : ratio ? "touchMove" : "touchEnd",
      touchPoints: ratio ? [{x: x + width * ratio, y: y + height / 2}] : []
    });
  }
  await session.detach();
}

async function checkReader(browser, mobile) {
  const {page, errors} = await gallery(browser, mobile);
  assert.equal(await page.locator(".tool-card:not(.slide-card)").count(), 3);
  assert.equal(await page.locator(".slide-card").count(), 1);
  assert(await page.locator("#addSlide").isHidden());
  await page.locator("#searchInput").fill("スライド");
  await page.locator("#searchInput").press("Tab");
  assert.equal(await page.locator("#gallery .viewer-card").count(), 1);
  await page.locator(".slide-card .tool-start").click();
  const reader = page.frameLocator(".slide-card.tool-open iframe");
  await checkNumber(reader, 1);
  assert.equal(await reader.locator("section.slide").count(), 8);
  await reader.locator("#next").click();
  await checkNumber(reader, 2);
  await page.evaluate(() => window.refresh());
  await checkNumber(reader, 2);
  await reader.locator("#prev").click();
  await checkNumber(reader, 1);
  await reader.locator("#next").press("ArrowRight");
  await checkNumber(reader, 2);
  await page.keyboard.press("ArrowLeft");
  await checkNumber(reader, 1);
  if (mobile) {
    await swipe(page, reader);
    await checkNumber(reader, 2);
  }
  await reader.locator("#fullscreen").click();
  await reader.locator("body.wide").waitFor();
  await page.keyboard.press("Escape");
  await reader.locator("body.wide").waitFor({state:"hidden"});
  await checkNumber(reader, mobile ? 2 : 1);
  await page.locator(".slide-card .tool-close").click();
  assert(await page.locator("#toolbar").isVisible());
  await page.goto(base + "?slide=horney");
  await checkNumber(reader, 1);
  assert.deepEqual(errors, []);
  await page.close();
  console.log("PASS deck navigation, rerender, fullscreen and deep link", mobile ? "touch" : "desktop");
}

async function checkEnneagram(browser, mobile) {
  const {page, errors} = await gallery(browser, mobile);
  const card = page.locator('[data-material-id="tool-enneagram-check"]');
  const quiz = card.frameLocator("iframe");
  assert.equal(await card.locator(".tool-bar a").getAttribute("href"), "tools/enneagram-check/");
  if (mobile) await page.goto(base + "?tool=enneagram-check");
  else await card.locator(".tool-start").click();
  await card.locator(".tool-close").waitFor();
  await quiz.locator("#r1").click();
  await quiz.locator("#r5").click();
  const result = quiz.locator(".result-panel");
  assert.match(await result.innerText(), /タイプ6\s*慎重派/);
  await quiz.locator(".row1 .detail-open").click();
  await quiz.locator("#detail-1[open]").waitFor();
  await page.keyboard.press("Escape");
  await quiz.locator("#detail-1").waitFor({state:"hidden"});
  await quiz.locator("#multi").click();
  await page.evaluate(() => window.refresh());
  assert.deepEqual((await result.innerText()).split(/\s+/), ["6", "慎重派"]);
  await quiz.locator("#m0").click();
  assert.deepEqual(await quiz.locator(".candidate:visible .number").allTextContents(), ["6", "8"]);
  await quiz.locator("button[type=reset]").click();
  assert(await quiz.locator("#multi").isChecked());
  assert.equal(await quiz.locator(".candidate:visible").count(), 9);
  assert.equal(await quiz.locator(".result:visible").count(), 0);
  await quiz.locator("#multi").click();
  assert.equal(await quiz.locator(".result:visible").count(), 1);
  assert.equal(await quiz.locator(".result.start:visible").count(), 1);
  await page.keyboard.press("Escape");
  await page.locator("#toolbar").waitFor();
  assert.equal(await page.locator(".tool-open").count(), 0);
  assert.deepEqual(errors, []);
  await page.close();
  console.log("PASS Enneagram check, details, multiple selection, rerender, reset and return", mobile ? "mobile" : "desktop");
}

async function checkAtlas(browser, mobile) {
  const {page, errors} = await gallery(browser, mobile);
  const card = page.locator('[data-material-id="tool-enneagram-atlas"]');
  const atlas = card.frameLocator("iframe");
  const title = "丸わかりエニアグラム大辞典";
  assert.equal(await card.locator(".tool-bar strong").innerText(), title);
  assert.equal(await card.locator(".tool-bar a").getAttribute("href"), "tools/enneagram-atlas/");
  assert.equal(await card.locator("iframe").getAttribute("sandbox"), "allow-scripts");
  if (mobile) await page.goto(base + "?tool=enneagram-atlas");
  else {
    await page.locator("#searchInput").fill(title);
    await page.locator("#searchInput").press("Tab");
    assert.equal(await page.locator("#gallery .viewer-card").count(), 1);
    await card.locator(".tool-start").click();
  }
  await card.locator(".tool-close").waitFor();
  assert.equal(await card.locator("iframe").getAttribute("title"), title);
  assert.equal(await atlas.locator("h1").innerText(), title);
  assert.equal(await atlas.locator(".topic").count(), 4);
  assert.equal(await atlas.locator(".card").count(), 12);
  assert(await atlas.locator("html").evaluate(el => el.scrollWidth <= el.clientWidth));
  await atlas.locator("#t3").click();
  const panel = atlas.locator("#panel3");
  await panel.locator(".c .action").click();
  await panel.locator(".c article").waitFor();
  await page.evaluate(() => window.refresh());
  assert(await panel.locator(".c .toggle").isChecked());
  await panel.locator(".c .head .home-link").click();
  // All four panels now stay in the document. Wait for the animated reset.
  await atlas.locator(".toggle:checked").waitFor({state: "detached"});
  assert.equal(await atlas.locator("h1").evaluate(() => scrollY), 0);
  assert.equal(await atlas.locator(".toggle:checked").count(), 0);
  assert.equal(await atlas.locator(".profile").count(), 9);
  assert.equal(await atlas.locator(".profile-links a").count(), 36);
  assert.equal(await atlas.locator(".profile-head .type-aliases").count(), 9);
  assert.equal(await atlas.locator("footer a[href]").count(), 0);
  await atlas.locator(".my-switch").click();
  for (const n of [4, 9]) await atlas.locator(`.item-${n} th .choose`).click();
  await atlas.locator("#my-mode").press("Escape");
  assert.equal(await atlas.locator("#my-mode").isChecked(), false);
  assert.equal(await page.locator(".tool-open").count(), 1);
  assert.equal(await atlas.locator(".my-choice:checked").count(), 2);
  assert.equal(await atlas.locator(".profile .my-tag:visible").count(), 2);
  await atlas.locator(".item-9 .type-name-link").click();
  await atlas.locator("#type-profile-9[data-current]").waitFor();
  await atlas.locator("#collapse-all").click();
  await atlas.locator("details[open]").waitFor({state: "detached"});
  assert.equal(await atlas.locator(".toggle:checked,.matrix-hit").count(), 0);
  assert.equal(await atlas.locator("h1").evaluate(() => scrollY), 0);
  assert.equal(await atlas.locator(".my-choice:checked").count(), 2);
  await atlas.locator(".chapters a[href='#lookup']").click();
  await atlas.locator(".matrix-block[open]").waitFor();
  assert.equal(await atlas.locator("details[open]").count(), 1);
  await page.evaluate(() => window.refresh());
  assert.equal(await atlas.locator(".my-choice:checked").count(), 2);
  await page.goto(base + "?tool=enneagram-atlas");
  await card.locator(".tool-close").waitFor();
  await atlas.locator(".my-switch").waitFor();
  assert.equal(await atlas.locator(".my-choice:checked").count(), 0);
  await atlas.locator("#type-profile-4 > summary").click();
  await atlas.locator("#type-profile-4:not([open])").waitFor();
  assert.match(await atlas.locator("#type-profile-4 .type-aliases").innerText(), /個性派・芸術家/);
  await atlas.locator(".item-4 .type-name-link").click();
  await atlas.locator("#type-profile-4[open][data-current]").waitFor();
  await atlas.locator(".matrix-block summary").click();
  assert.equal(await atlas.locator(".matrix-block[open]").count(), 0);
  await atlas.locator(".back-top").click();
  await atlas.locator(".matrix-block[open]").waitFor();
  const frame = await (await card.locator("iframe").elementHandle()).contentFrame();
  await frame.waitForFunction(() => scrollY < 1);
  await atlas.locator("h1").press("Escape");
  await page.locator("#toolbar").waitFor();
  assert.equal(await page.locator(".tool-open").count(), 0);
  assert.deepEqual(errors, []);
  await page.close();
  console.log("PASS atlas title, navigation, rerender and return", mobile ? "mobile" : "desktop");
}

async function checkImageLoading(browser, mobile) {
  const {page, errors} = await gallery(browser, mobile);
  const fetched = new Set();
  await page.route(base + "mock-photo/*", route => {
    const id = route.request().url().split("/").pop();
    fetched.add(id);
    const height = id === "0" ? 960 : 360;
    return route.fulfill({contentType: "image/svg+xml",
      body: `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="${height}"/>`});
  });
  await page.evaluate(() => {
    window.data = Object.fromEntries(Array.from({length:64}, (_, i) =>
      [i, {title:"Photo " + i, sortOrder:i+1, tags:["photo","tag" + i], imageUrl:"/mock-photo/" + i}]));
    window.refresh();
  });
  const ready = index => page.waitForFunction(i =>
    document.querySelectorAll("#gallery img")[i]?.naturalWidth === 640, index);
  const images = page.locator("#gallery img");
  await ready(0);
  assert.equal(await images.count(), 64);
  assert(!fetched.has("63"));
  assert(await images.last().getAttribute("data-src"));
  await page.locator("#imageOnlyToggle").check();
  await ready(0);
  assert(await images.first().evaluate(img => Math.abs(img.height / img.width - 1.5) < 0.01));
  assert(await images.last().evaluate(img => img.height > 0));
  await images.last().scrollIntoViewIfNeeded();
  await ready(63);
  assert(fetched.has("63"));
  await page.locator("#searchInput").fill("tag32");
  await ready(0);
  assert.equal(await images.count(), 1);
  assert.equal(await images.first().getAttribute("src"), "/mock-photo/32");
  assert.deepEqual(errors, []);
  await page.close();
  console.log("PASS deferred image transfers, natural ratio, scrolling and filtering", mobile ? "mobile" : "desktop");
}

async function checkOrder(browser, mobile) {
  const {page, errors} = await gallery(browser, mobile, true);
  await page.evaluate(() => {
    for (const [id, n] of [["blue", 12], ["green", 9], ["orange", 25]]) {
      Object.assign(window.data[id], { sortOrder: n, tags: [id === "green" ? "hidden" : "keep"] });
    }
    window.refresh();
  });
  const edit = id => page.locator(`[data-material-id="${id}"] [data-edit-order]`);
  const input = page.locator("#orderInput");
  const save = page.locator("#orderSave");
  const dialog = page.locator("#orderEditor");
  const numbers = () => page.evaluate(() => ["blue", "green", "orange"].map(id => window.data[id].sortOrder));
  await page.locator("#searchInput").fill("keep");
  await page.locator("#searchInput").press("Tab");
  await edit("orange").click();
  assert.equal(await input.inputValue(), "25");
  for (const invalid of ["", "0", "00", "-1", "01", "3.2", "1e2", " 12", "a12", "１２", "1000", "12345"]) {
    await input.fill(invalid);
    assert(await save.isDisabled(), invalid);
    await input.press("Enter");
    assert(await dialog.isVisible());
  }
  await input.fill("9");
  assert.match(await page.locator("#orderNotice").innerText(), /同じ番号/);
  await input.press("Escape");
  assert.deepEqual(await numbers(), [12, 9, 25]);
  await edit("orange").click();
  await input.fill("1");
  // A fresh snapshot can change array indices while the dialog is open.
  await page.evaluate(() => {
    window.data = Object.fromEntries(Object.entries(window.data).reverse());
    window.refresh();
  });
  await save.click();
  await dialog.waitFor({state: "hidden"});
  assert.deepEqual(await numbers(), [12, 9, 1]);
  assert.equal(await page.locator("#searchInput").inputValue(), "keep");
  assert.equal(await page.locator("#gallery .viewer-card").first().getAttribute("data-material-id"), "orange");
  await edit("blue").click();
  await input.fill("13");
  await page.evaluate(() => { window.data.blue.sortOrder = 11; window.refresh(); });
  await save.click();
  await page.locator("#orderError").waitFor();
  assert.deepEqual(await numbers(), [11, 9, 1]);
  await page.locator("#orderCancel").click();
  await page.locator("#searchInput").fill("");
  await page.locator("#searchInput").press("Tab");
  await edit("tool-enneagram-atlas").click();
  await input.fill("999");
  await input.press("Enter");
  await dialog.waitFor({state: "hidden"});
  assert.equal(await page.evaluate(() => window.data["tool-enneagram-atlas"].sortOrder), 999);
  await edit("blue").click();
  await page.evaluate(() => window.changeUser({uid:"visitor"}));
  await dialog.waitFor({state: "hidden"});
  assert.equal(await page.locator("[data-edit-order]").count(), 0);
  assert.deepEqual(errors, []);
  await page.close();
  console.log("PASS single-record ordering, validation, filters, conflicts and permissions", mobile ? "mobile" : "desktop");
}

async function checkEditor(browser) {
  const {page, errors} = await gallery(browser, false, true);
  assert.equal(await page.evaluate(() => window.data["tool-enneagram-check"].appUrl), "tools/enneagram-check/");
  assert.equal(await page.evaluate(() => window.data["tool-enneagram-atlas"].title), "丸わかりエニアグラム大辞典");
  await page.locator("#toolbarToggle").click();
  await page.locator("#addSlide").click();
  const picker = page.locator("dialog.slide-picker");
  const save = picker.locator('[type="submit"]');
  await picker.locator('[name="deckName"]').fill("並び替えのテスト");
  await picker.getByRole("checkbox", {name:"blue"}).check();
  await save.click();
  assert.match(await picker.locator('[role="alert"]').innerText(), /2枚/);
  await picker.getByRole("checkbox", {name:"orange"}).check();
  await picker.getByRole("button", {name:"2枚目を前へ"}).click();
  await save.click();
  await picker.waitFor({state:"hidden"});
  assert.deepEqual(await page.evaluate(() => window.data.created.slideIds), ["orange", "blue"]);
  const card = page.locator('.slide-card[data-material-id="created"]');
  await card.getByRole("button", {name:"スライドを編集"}).click();
  await picker.getByRole("checkbox", {name:"green"}).check();
  await picker.getByRole("button", {name:"1枚目を外す"}).click();
  await save.click();
  await picker.waitFor({state:"hidden"});
  assert.deepEqual(await page.evaluate(() => window.data.created.slideIds), ["blue", "green"]);
  assert.equal(await page.locator("#gallery .image-button").count(), 3);
  await card.locator(".tool-start").click();
  const reader = card.frameLocator("iframe");
  await checkNumber(reader, 1, 2);
  await reader.locator("#next").click();
  await checkNumber(reader, 2, 2);
  assert.deepEqual(errors, []);
  await page.close();
  console.log("PASS add and edit an ordered image deck without changing source images");
}

(async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium"});
  try {
    await checkImageLoading(browser, false);
    await checkImageLoading(browser, true);
    await checkReader(browser, false);
    await checkReader(browser, true);
    await checkEnneagram(browser, false);
    await checkEnneagram(browser, true);
    await checkAtlas(browser, false);
    await checkAtlas(browser, true);
    await checkOrder(browser, false);
    await checkOrder(browser, true);
    await checkEditor(browser);
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });

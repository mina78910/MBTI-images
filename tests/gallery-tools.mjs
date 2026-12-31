// Run offline with Node 22+ from the repository root.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { firstTool, firstSlide, enneagramCheck, enneagramAtlas, slidePath, galleryEntries, toolPath, toolMarkup } from "../gallery-tools.js";

const hosts = ["https://mbti-images.vercel.app/", "https://mina78910.github.io/MBTI-images/"];
for (const base of hosts) {
  globalThis.document = { baseURI: base };
  for (const path of ["tools/enneagram", "./tools/enneagram/", base + "tools/enneagram/index.html"]) {
    assert.equal(toolPath(path), firstTool.appUrl);
  }
  for (const path of ["", {}, null, "javascript:alert(1)", "//example.com/tools/other/",
    base + "tools/../index.html", "tools/%22x/", "tools/other/?url=x", "tools/other/file.html"]) {
    assert.equal(toolPath(path), "");
  }
  const image = Object.freeze({ id: "old-image", tags: ["既存"], sortOrder: 17, imageUrl: "old.png" });
  const shipped = galleryEntries([image]);
  assert.deepEqual(shipped.pending, [firstTool, firstSlide, enneagramCheck, enneagramAtlas]);
  assert.equal(shipped.entries[0], image);
  assert.equal(shipped.entries[1].id, firstTool.id);
  assert.equal(shipped.entries[3].id, "tool-enneagram-check");
  assert.equal(toolPath(base + "tools/enneagram-check/index.html"), enneagramCheck.appUrl);
  assert.deepEqual(galleryEntries([firstTool, firstSlide]).pending, [enneagramCheck, enneagramAtlas]);
  assert.deepEqual(galleryEntries([firstTool, firstSlide, enneagramCheck]).pending, [enneagramAtlas]);
  assert.equal(toolPath(base + "tools/enneagram-atlas/index.html"), enneagramAtlas.appUrl);
  assert.equal(shipped.entries[4].title, "丸わかりエニアグラム大辞典");
  assert(Number.isFinite(shipped.entries[4].createdAt.seconds));
  const previous = "エニアグラム3分類図鑑";
  const legacy = Object.freeze({ ...enneagramAtlas, title: previous, sortOrder: 8,
    appUrl: base + "tools/enneagram-atlas/index.html", tags: Object.freeze([previous, "独自タグ"]) });
  const migrated = galleryEntries([legacy, firstTool, firstSlide, enneagramCheck]);
  assert.deepEqual(migrated.pending, []);
  assert.deepEqual(migrated.entries[0], { ...legacy, title: enneagramAtlas.title,
    tags: [enneagramAtlas.title, "独自タグ", "3分類"] });
  assert.equal(migrated.entries.length, 4);
  assert.equal(galleryEntries([{ ...firstTool, title: previous }]).entries[0].title, previous);
  const savedAtlas = { ...enneagramAtlas, title: "図鑑の編集", sortOrder: 4 };
  const savedCheck = { ...enneagramCheck, title: "編集済み", sortOrder: 3 };
  const edited = { ...firstTool, tags: ["変更済み"], sortOrder: 7 };
  const saved = [image, edited, firstSlide, savedCheck, savedAtlas];
  assert.deepEqual(galleryEntries(saved), { entries: saved, pending: [] });
  const otherId = { ...firstTool, id: "manual-id", appUrl: base + "tools/enneagram/" };
  const otherCheck = { ...savedCheck, id: "manual-check", appUrl: base + "tools/enneagram-check/" };
  const manualTools = [otherId, firstSlide, otherCheck, { ...savedAtlas, id: "manual-atlas", appUrl: base + savedAtlas.appUrl }];
  assert.deepEqual(galleryEntries(manualTools), { entries: manualTools, pending: [] });
  const removed = { ...edited, removed: true };
  const removedAtlas = { ...savedAtlas, removed: true };
  const removedCheck = { ...savedCheck, removed: true };
  assert.deepEqual(galleryEntries([removed, image, {...firstSlide, removed:true}, removedCheck, removedAtlas]), { entries: [image], pending: [] });
  assert.deepEqual(galleryEntries([image, edited, firstSlide, removedCheck, removedAtlas]), { entries: [image, edited, firstSlide], pending: [] });
  assert.deepEqual(galleryEntries([{ id: firstTool.id, imageUrl: "x" }]).pending, [firstSlide, enneagramCheck, enneagramAtlas]);
  assert.equal(slidePath(base + "slide-decks/horney/index.html"), firstSlide.appUrl);
  assert.equal(slidePath(firstTool.appUrl), "");
  assert.equal(toolPath(firstSlide.appUrl), "");
  for (const invalid of ["javascript:bad", "slide-decks/../", "slide-decks/%22/", "slide-decks/test/?x=1", "https://example.org/slide-decks/horney/"]) {
    assert.equal(slidePath(invalid), "");
  }
  assert.match(toolMarkup(firstSlide, String), /sandbox="allow-scripts" allowfullscreen/);
  const manual = {...firstSlide, id: "another", appUrl: base + "slide-decks/horney/"};
  assert.deepEqual(galleryEntries([manual]).pending, [firstTool, enneagramCheck, enneagramAtlas]);
  assert.match(toolMarkup(edited, String), /sandbox="allow-scripts"/);
  assert.doesNotMatch(toolMarkup({ ...edited, appUrl: "https://example.org/" }, String), /iframe/);
}
const html = readFileSync(new URL("../tools/enneagram/index.html", import.meta.url), "utf8");
console.log("PASS relative URLs, sandbox, image compatibility, deduplication, removal");

const codes = "INTJ INTP ENTJ ENTP INFJ INFP ENFJ ENFP ISTJ ISFJ ESTJ ESFJ ISTP ISFP ESTP ESFP".split(" ");
assert.doesNotMatch(html, /<input\b|<textarea\b|contenteditable/i);
// Read down each type column independently of the row-oriented source data.
const columns = [
  [470,31,129,12,402,36,173,12,668,178,293,72,18,36,6,3],
  [10,4,7,26,206,108,545,216,5,345,10,612,1,93,11,144],
  [321,27,595,307,60,14,324,134,79,27,408,227,83,76,338,366],
  [256,106,8,81,345,899,76,372,7,21,4,13,31,564,12,104],
  [1694,1125,56,255,334,110,9,19,179,17,15,0,170,15,7,1],
  [275,222,48,179,256,376,116,243,497,396,128,161,389,408,111,203],
  [21,50,50,1236,7,36,113,1157,0,7,17,91,103,90,793,1122],
  [561,29,778,288,30,6,63,56,106,5,426,8,598,64,656,12],
  [72,274,5,80,389,740,161,173,90,521,7,122,536,553,60,66]
];
const rows = Object.fromEntries([...html.matchAll(/([IE][NS][TF][JP]):\s*(\[[\d, ]+\])/g)]
  .map(([,code,values]) => [code, JSON.parse(values)]));
assert.deepEqual(Object.keys(rows).sort(), [...codes].sort());
for (const [index, code] of codes.entries()) {
  assert.deepEqual(rows[code], columns.map(column => column[index]), code);
}
console.log("PASS all 144 scores and button-only selection");

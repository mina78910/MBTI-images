// Run offline with Node 22+ from the repository root.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { firstTool, galleryEntries, toolPath, toolMarkup } from "../gallery-tools.js";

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
  assert.equal(shipped.needsRegistration, true);
  assert.equal(shipped.entries[0], image);
  assert.equal(shipped.entries[1].id, firstTool.id);
  const edited = { ...firstTool, tags: ["変更済み"], sortOrder: 7 };
  assert.deepEqual(galleryEntries([image, edited]), { entries: [image, edited], needsRegistration: false });
  const otherId = { ...firstTool, id: "manual-id", appUrl: base + "tools/enneagram/" };
  assert.deepEqual(galleryEntries([otherId]).entries, [otherId]);
  const removed = { ...edited, removed: true };
  assert.deepEqual(galleryEntries([removed, image]), { entries: [image], needsRegistration: false });
  assert.equal(galleryEntries([{ id: firstTool.id, imageUrl: "x" }]).needsRegistration, false);
  assert.match(toolMarkup(edited, String), /sandbox="allow-scripts"/);
  assert.doesNotMatch(toolMarkup({ ...edited, appUrl: "https://example.org/" }, String), /iframe/);
}
const html = readFileSync(new URL("../tools/enneagram/index.html", import.meta.url), "utf8");
const actual = Object.fromEntries([...html.matchAll(/([IE][NS][TF][JP]):\['[^']+','([1-9]{3})'\]/g)].map(m=>[m[1],m[2]]));
assert.deepEqual(actual, {
  INTJ:"513", INTP:"549", ENTJ:"831", ENTP:"738", INFJ:"419", INFP:"492", ENFJ:"231", ENFP:"742",
  ISTJ:"165", ISFJ:"269", ESTJ:"183", ESFJ:"263", ISTP:"596", ISFP:"947", ESTP:"783", ESFP:"723"
});
console.log("PASS relative URLs, sandbox, image compatibility, deduplication, removal, 16 mappings");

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
for (const [index, code] of Object.keys(actual).entries()) {
  assert.deepEqual(rows[code], columns.map(column => column[index]), code);
}
console.log("PASS all 144 scores and button-only selection");

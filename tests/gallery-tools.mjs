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

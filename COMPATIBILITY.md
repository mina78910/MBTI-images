# Browser compatibility

Modern browsers use the Firebase v12 module in `index.html` and retain all
authentication, upload, edit, realtime-update, and viewing features.

Browsers that do not support JavaScript modules, including Safari on iOS 9,
load `legacy-viewer.js` through the `nomodule` attribute. This ES5-only viewer
reads the public `materials` collection through the Firestore REST API and
supports:

- viewing the image list;
- inclusive and exclusive tag filtering;
- choosing from the registered tag list;
- switching between date and saved custom order; and
- enlarging an image card.

Both modern and legacy viewers support the slideshow button to the left of
the landscape-view button. It automatically scrolls the current filtered list
from the current position toward the bottom, preserving the selected order
and image size. Small cards scroll together as a grid; large cards scroll
through their full height. The array is not reversed.

The upper menu's 「画像のみ表示」 checkbox hides image-card tags, editing
controls, backgrounds, borders, and shadows, and displays images at their
natural aspect ratio. The upper menu remains available, including tag search
and exclusion filters. Filtering and slideshows continue to use the current
display mode. Uncheck the box to restore the normal cards; the filter and
image-size selections are preserved. This also works in the legacy viewer.

Speed can be changed during playback: slow (20 pixels/second), standard
(40 pixels/second), or fast (80 pixels/second). The same button or Escape stops
playback. At the bottom, playback rewinds to the top in 450 milliseconds and
continues at the selected speed, looping through the current filtered list.
With reduced motion enabled, the rewind is instant. A list that fits on screen
remains still. Playback stops when filtering leaves no images or when the browser
tab becomes hidden. The playback controls
remain in their original position in the upper toolbar during playback.
The modern portrait landscape fallback
scrolls its rotated app container instead of the document.
The 「開く」 button stays fixed to the viewport when the menu is closed,
including while scrolling the rotated landscape container. In the portrait
landscape fallback it rotates with the images and sits at the rotated view's
upper-right (the physical viewport's lower-right). In physical landscape or
normal view it remains upright at the viewport's upper-right.

For regression checks, serve this directory with
`python3 -m http.server 8000 --bind 127.0.0.1`, then run
`node tests/slideshow.cjs` with Playwright installed and Chromium available at
`/usr/bin/chromium` (or set `CHROMIUM_PATH`). The test uses mocked Firebase
responses, makes no production writes, and covers desktop, mobile, rotated
landscape, filtering, speed changes, stopping, end of list, and the legacy viewer.

The legacy path is intentionally read-only. It does not provide Google login,
uploads, tag editing, deletion, manual ordering, fullscreen/orientation lock,
or realtime updates. Refresh the page to retrieve later Firestore changes.

The fallback depends on the existing Firestore rule which allows public reads
of `materials`. Keep write access restricted to the administrator.

## Interactive tools

Publish each self-contained tool as `tools/<slug>/index.html`. Use a short
ASCII directory name (letters, numbers, underscores or hyphens). In the expanded
administrator menu choose 「ツールを追加」, enter a title, the relative URL
(e.g. `tools/enneagram/`), and comma-separated tags. The gallery validates
the URL against its own tools directory, checks for an HTML response and
stores the relative path in Firestore. Updating that HTML updates both
the thumbnail and the expanded view at the next load. Only put public
content here. Both Vercel and GitHub Pages serve these files.

Documents in `materials` without `type: "app"` keep their image behavior.
Apps use `appUrl`, `title`, `tags`, `ownerId`, `createdAt`, and the same optional
ordering fields as images. They have no image upload, overwrite, or Storage
deletion. 「一覧から外す」 removes a registration, not the deployed HTML.
Image-only mode and the read-only legacy viewer omit apps.

The Enneagram reference chart, quick check and atlas ship as default entries in
`gallery-tools.js`. The first administrator session creates missing records
at `materials/tool-enneagram`, `materials/tool-enneagram-check` and
`materials/tool-enneagram-atlas` in separate
Firestore transactions. Each transaction preserves existing records.
A saved document takes precedence, including a removal marker (`removed: true`)
to prevent automatic re-creation. No changes to Firebase rules are needed.

Each iframe is sandboxed with scripts only. To fit the card to the tool's
content it may send `{type: "gallery-height", height: number}` to its parent on
resize and when receiving `gallery-measure`. It may send `gallery-close` on Escape.
The viewer accepts those messages only from the active iframe. Opening
`?tool=enneagram` expands the reference chart in its normal position within
the list. Open the quick check with `?tool=enneagram-check` or use
`tools/enneagram-check/` on its own. Escape closes an open detail dialog
before returning to the gallery. Reset clears choices and keeps the current
selection mode.

Open 丸わかりエニアグラム大辞典 via `?tool=enneagram-atlas` or directly at
`tools/enneagram-atlas/`. It uses the standard scrollable frame so the sticky
headers stay visible. 「すべてのタブを閉じる」 folds all sections, including nested
details, without clearing the in-memory Myタイプ selections. External references
open in the standalone version.

Run `node tests/gallery-tools.mjs` (Node 22.12 or later) for offline checks.
The browser test above also covers the mixed list, a reverse lookup, the
return to the grid, image-only mode and an app record in the legacy response.

## Slide decks

The light-blue 「スライドを見る」 cards use the same sandbox and registration
as tools. The built-in eight-page deck is available at `?slide=horney` in
the gallery and at `slide-decks/horney/` on its own. Edit its HTML and CSS
in this repository. For a new HTML deck, copy that directory to a new slug,
keep the shared viewer scripts and styles, and replace the contents of
`.deck` with one `section.slide` per page. After deploying, choose
「スライドを追加」 → 「公開済みのHTML」 and enter `slide-decks/<slug>/`.

To group gallery images, use 「スライドを追加」 → 「画像集から選択」, choose
at least two images and set their order. This stores the ordered image IDs
in `slideIds` and uses the reserved URL `slide-decks/photos/`. The share
link is `?slide=photos.<document-id>`. Removing a deck keeps its source
images. Replacing an image updates its slides, and removing an image leaves
a placeholder until the deck is edited.

With the same local server and Chromium setup, run `node tests/decks.cjs`
to check navigation, swiping, fullscreen, card updates, and the image picker
using in-memory Firebase data.

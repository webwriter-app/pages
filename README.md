<!-- webwriter:metadata:start -->
# Pages (`@webwriter/pages@3.3.0`)
[License: MIT](LICENSE) · Version 3.3.0 · `npm install @webwriter/pages`

Present content as slides, tabs, carousels, or branching pages.
<!-- webwriter:metadata:end -->

<!-- webwriter:manual:start -->
Slides and Pages both show one `<webwriter-page>` child at a time. Use `<webwriter-slides>` for presentations. Use `<webwriter-pages>` for these views:

- **Tabs** (no `type`): a few named sections read in any order, such as "Task", "Hints", "Solution". Give every page a short `label`; it is the tab text.
- **Carousel** (`type="carousel"`): a compact sequence, such as an image series with one image or video per page.

### Tabbed pages and branching scenarios

Choose **Pages** to start with a blank tab. Choose **Branching Scenario** to start with one blank page. Type over the hint and add choices to connect more pages. Readers never see the hint. New scenarios use `<webwriter-branching-scenario>` with one `<webwriter-branching-page>` child per destination. Existing `<webwriter-pages type="branches">` documents keep their original elements and choices.

### Full-page board

Insert **Board** as a block or choose it in the layout switcher. Start with one empty column. Type a heading and press Enter to add a card. Drag cards between columns or group related columns. The board keeps its columns, headings and cards as HTML inside `<webwriter-board class="ww-board">`.

### Full-page canvas

Insert **Canvas** as a scrollable block and drag its bottom edge to adjust its height. Choose it in the layout switcher for an infinite canvas. Double-click empty space to write, or drag an item from the ribbon. On the infinite canvas, hold Space and drag to pan. Use the minimap to set the starting view for readers. The positioned items are direct children of `<webwriter-canvas>`.

### Full-page slides

Insert **Slides** as a block or choose it in the layout switcher. Both use free positioning on every slide. Double-click empty space on the active slide to add text. Readers can click a thumbnail or use the arrow keys to switch slides.

The slide sits at the top of the grey workspace and keeps its aspect ratio as the window changes size. Previews sit below it by default. They move to the left when that leaves more room for the slide. Only the preview list scrolls. Drag from the slide background or grey margin to select several items. Use **Group** to move, resize or rotate them together. Click a selected group member again to edit it individually. Existing `<webwriter-pages type="pages">` presentations still work without conversion.

### Branching scenarios

In the graph, drag with the middle mouse button to pan and use the mouse wheel to zoom around the pointer.

Readers have no previous/next controls and cannot go back on their own, so offer a choice such as "Start again" on an ending where it helps. `node-x` and `node-y` may be left out.

### Choice conditions

A choice can wait for another widget in the document that publishes signals, such as a quiz score. Add to the choice object in `branches`:

- `when`: an array of `{"source":"#ID[SIGNAL]","op":OP,"value":VALUE}`. `source` names an element by its unique `id` and one of its read-only signals; `op` is `==`, `!=`, `>=`, `>`, `<=` or `<` (the last four compare numbers only); `value` is a number, `true`/`false` or a string, compared exactly.
- `whenMatch`: `"and"` (default, all conditions hold) or `"or"` (at least one).
- `whenUnmet`: `"disable"` (default, the button is disabled) or `"hide"`.

Example: `{"target":"bonus","label":"Bonus task","when":[{"source":"#quiz-1[score]","op":">=","value":0.8}],"whenUnmet":"hide"}`. A condition whose element or signal is missing counts as not met; a malformed condition is ignored.

### Editing and limitations

In the editor, drag thumbnails or tabs to reorder pages, or press Space or Enter on a thumbnail. The Branches view adds a graph in which authors arrange the pages and connect choices; it saves them in the pages' attributes.

- On a touch screen in edit mode, dragging on a thumbnail does not scroll the thumbnail strip; its select buttons still work.
- This version publishes its `page` and `count` signals as writable signals, which WebWriter skips, so choice conditions and effects that read them stay unmet.
<!-- webwriter:manual:end -->

<!-- webwriter:reference:start -->
## Usage
Each widget is a custom element with a script and a stylesheet. From a CDN:

```html
<link href="https://cdn.jsdelivr.net/npm/@webwriter/pages/dist/widgets/webwriter-pages.css" rel="stylesheet">
<script type="module" src="https://cdn.jsdelivr.net/npm/@webwriter/pages/dist/widgets/webwriter-pages.js"></script>
<webwriter-pages></webwriter-pages>
```

With a bundler, run `npm install @webwriter/pages` and import `@webwriter/pages/widgets/webwriter-pages.js`.

## `WebwriterPages` (`<webwriter-pages>`)

Shows its `webwriter-page` children one page at a time as tabs (default),
as a compact carousel, or as a branching scenario in which readers move only by the choices of each page.
Write only `webwriter-page` children, at least one, in reading order, and pick the view with `type`.
For legacy scenarios, set `type="branches"` and `start-page`, and give every page a unique `page-key` and its
choices in `branches`; a page without choices is an ending.

Outside Branches, readers also move with the arrow keys and, in fullscreen, by swiping. On paper all pages
print one after another without the controls. A `section` converts to pages (one per nested `section`,
otherwise one page); a page converts to a `details` element with its label as the summary.

| Name (Attribute Name) | Type | Description | Default |
| :-- | :-- | :-- | :-- |
| `type` | `"tabs" \| "pages" \| "carousel" \| "branches"` | `"tabs"`: a tab strip with the page labels; `"pages"`: legacy slides (use `webwriter-slides` for new decks); `"carousel"`: compact previous/next controls over the page; `"branches"`: readers move only by each page's choices. Any other value means `"tabs"`. Older documents may add the deprecated `hide-pagination` to `type="pages"`, which shows Carousel; write `type="carousel"` instead. | `"tabs"` |
| `startPage` (`start-page`) | `string` | Branches only: the `page-key` of the page readers see first, e.g. `start-page="intro"`. Absent, empty or unknown keys start at the first child page. Removing the start page in the editor removes this attribute. | `""` |
| `completionIndicators` (`completion-indicators`) | `boolean` | Checkmarks each tab or thumbnail whose page the reader saw to its end and then left; a checkmark in the controls turns green once all pages count (Carousel shows only that one). The last page counts only after moving back. Progress is not saved and resets on reload. Off in edit mode and with `type="branches"`. | `false` |
| `orientation` | `"landscape" \| "portrait"` | Page shape in every view, fullscreen and the preview cards: `"landscape"` (default) 16:9, `"portrait"` 9:16. Any other value means landscape. `page-aspect-ratio` overrides the page ratio. | `"landscape"` |
| `pageAspectRatio` (`page-aspect-ratio`) | `number \| undefined` | Optional custom page width/height ratio as a decimal number, e.g. `1.333` for 4:3 or `1` for square; clamped to 0.5–3. Overrides the ratio of `orientation`; absent or non-numeric values use `orientation`. | `undefined` |

**Signals:**
- `page` (number): Position of the page shown among the pages, from 1 to `count` (in Branches too, where it is not the number of steps taken). It changes when readers or authors move to another page.
- `count` (number): Number of pages.

**Properties:**
- `type`: The current view (`"tabs"`, `"pages"`, `"carousel"` or `"branches"`), read from the `type` attribute. Setting it writes `type` and removes the deprecated `hide-pagination`; `null` removes `type` (Tabs).
- `activePageIndex`: Index of the currently active page.
- `actions`: The drawer declarations with the availability of the page actions, which follows the pages.
- `layoutState`: Identify the current layout from authored settings, including legacy slide decks.
- `editingSurface`: The editor can position content on the active slide in full-page mode.
- `activePage`: The active page element based on the activePageIndex.
- `hasNextPage`: False if Pages is on the last page.
- `hasPreviousPage`: False if Pages is on the first page.

**Slots:**
- default: `webwriter-page` elements only, one per page, in reading order (at least one).

**Events:**
- `optionschange`: Tells the editor that the view or the availability of the page actions changed.

**CSS parts:**
- `actions`: The pane of thumbnails and controls below or beside the page.
- `tabs`: The strip of tabs and controls above the page.
- `thumbnail`: One page thumbnail in the strip.
- `tab`: One tab in the tab strip.
- `branch-editor`: The editing-only Scene graph in Branches view.
- `branch-controls`: The bottom pane of choices and continuation controls in Branches view.

**CSS properties:**
- `--ww-text-color`: Text color of the controls, tabs and Branches pane; inherited when unset.
- `--ww-font-family`: Font of the controls, tabs and Branches pane; inherited when unset.
- `--ww-theme-accent-1`: Accent color of the selected thumbnail or tab, focus rings and Branches controls.

**Methods:**
- `resetPageAspectRatio()`: Restore the exact orientation default by removing the authored override.
- `loadSections(fragment)`: Replaces the pages with the pages a `section` stands for; declines anything else.
- `toDetails()`: One `details` per page with its label as summary; `null` without pages.
- `duplicateActivePage()`: Duplicate the active page; see `duplicatePage`.
- `addPage(index)`: Add a page after the page at `index` or at the end and show it. Full-page slides start blank. Other pages start with an empty paragraph.
- `duplicatePage(index)`: Insert a copy of the page at `index` after it and show it; the copy has no `page-key`, `node-x` or `node-y`.
- `removeActivePage()`: Remove the currently active page element.
- `removePage(pageIndex)`: Remove the page at `pageIndex` unless it is the only one, together with the choices that lead to it and `start-page` if it named it, and return editor selection to the start of the page shown next.
- `nextPage(backwards, step)`: Show the page `step` pages further on, or back with `backwards`, stopping at the first or last page.

**Editing config:** `label: Pages` · `resize: inline` · `propagateEvents: keydown` · `definingAsContext: true` · `definingForContent: true` · `content: webwriter-page+`

## `WebwriterBoard` (`<webwriter-board>`)

Import `@webwriter/pages/widgets/webwriter-board.js`. The widget supplies column and card operations through `structuralEditing`. The editor displays its controls and groups edits for undo. Each column is a `section.ww-board-column` containing an `h2` and its `article.ww-board-card` elements.

## `WebwriterCanvas` (`<webwriter-canvas>`)

Import `@webwriter/pages/widgets/webwriter-canvas.js`. Place text, media or widgets in the default slot. The widget exposes itself as its editing surface in a block and uses an infinite viewport when it fills the page. The same widget controller handles pan, zoom, the minimap and starting views in the editor and in exported HTML. Its `surfaceOptions` describe the permanent grid and allow vertical resizing of a block.

## `WebwriterBranchingScenario` (`<webwriter-branching-scenario>`)

Import `@webwriter/pages/widgets/webwriter-branching-scenario.js`. Set `start-page` to the key of the initial page. Add one direct `<webwriter-branching-page>` child for each destination. The scenario opens in the graph editor when you expand the graph in edit mode.

## `WebwriterBranchingPage` (`<webwriter-branching-page>`)

Use a unique `page-key` in the scenario. Put ordinary flow content inside the page. Its `branches` attribute contains the choices and their destination keys. A page without choices ends the path.

## `WebwriterSlides` (`<webwriter-slides>`)

A presentation with one direct webwriter-page child per slide.

| Name (Attribute Name) | Type | Description | Default |
| :-- | :-- | :-- | :-- |
| `completionIndicators` (`completion-indicators`) | `boolean` | Checkmarks each tab or thumbnail whose page the reader saw to its end and then left; a checkmark in the controls turns green once all pages count (Carousel shows only that one). The last page counts only after moving back. Progress is not saved and resets on reload. Off in edit mode and with `type="branches"`. | `false` |
| `orientation` | `"landscape" \| "portrait"` | Page shape in every view, fullscreen and the preview cards: `"landscape"` (default) 16:9, `"portrait"` 9:16. Any other value means landscape. `page-aspect-ratio` overrides the page ratio. | `"landscape"` |
| `pageAspectRatio` (`page-aspect-ratio`) | `number \| undefined` | Optional custom page width/height ratio as a decimal number, e.g. `1.333` for 4:3 or `1` for square; clamped to 0.5–3. Overrides the ratio of `orientation`; absent or non-numeric values use `orientation`. | `undefined` |

**Signals:**
- `page` (number): Position of the page shown among the pages, from 1 to `count` (in Branches too, where it is not the number of steps taken). It changes when readers or authors move to another page.
- `count` (number): Number of pages.

**Properties:**
- `layoutState`: Ignore the generated thumbnail when checking whether a new deck is empty.
- `activePageIndex`: Index of the currently active page.
- `editingSurface`: The editor can position content on the active slide in full-page mode.
- `activePage`: The active page element based on the activePageIndex.
- `hasNextPage`: False if Pages is on the last page.
- `hasPreviousPage`: False if Pages is on the first page.

**Slots:**
- default: Slides in reading order.

**Events:**
- `optionschange`: Tells the editor that the view or the availability of the page actions changed.

**CSS parts:**
- `actions`: The pane of thumbnails and controls below or beside the page.
- `thumbnail`: One page thumbnail in the strip.

**CSS properties:**
- `--ww-text-color`: Text color of the controls, tabs and Branches pane; inherited when unset.
- `--ww-font-family`: Font of the controls, tabs and Branches pane; inherited when unset.
- `--ww-theme-accent-1`: Accent color of the selected thumbnail or tab, focus rings and Branches controls.

**Methods:**
- `resetPageAspectRatio()`: Restore the exact orientation default by removing the authored override.
- `loadSections(fragment)`: Replaces the pages with the pages a `section` stands for; declines anything else.
- `toDetails()`: One `details` per page with its label as summary; `null` without pages.
- `duplicateActivePage()`: Duplicate the active page; see `duplicatePage`.
- `addPage(index)`: Add a page after the page at `index` or at the end and show it. Full-page slides start blank. Other pages start with an empty paragraph.
- `duplicatePage(index)`: Insert a copy of the page at `index` after it and show it; the copy has no `page-key`, `node-x` or `node-y`.
- `removeActivePage()`: Remove the currently active page element.
- `removePage(pageIndex)`: Remove the page at `pageIndex` unless it is the only one, together with the choices that lead to it and `start-page` if it named it, and return editor selection to the start of the page shown next.
- `nextPage(backwards, step)`: Show the page `step` pages further on, or back with `backwards`, stopping at the first or last page.

**Editing config:** `label: Slides` · `content: webwriter-page+` · `propagateEvents: keydown` · `uninsertable: true`

## `WebwriterPage` (`<webwriter-page>`)

One page of a `webwriter-pages` or `webwriter-slides` widget, used only as its direct child. It holds ordinary flow content
(headings, paragraphs, lists, tables, media, other widgets). Slides clip overflow. Other views scroll.
Outside full-page slides, a page containing only an image, picture, video, audio, SVG, canvas, iframe, embed or object
has no padding and shows that media at full page size, scaled to fit without stretching or cropping.

| Name (Attribute Name) | Type | Description | Default |
| :-- | :-- | :-- | :-- |
| `active` | `boolean` | Runtime state set by the parent: true while this page is the one shown. Not reflected and overwritten on every update, so do not write it in markup. | `false` |
| `label` | `string` | Plain-text page name for its tab, its Branches graph node and as the default text of choices leading here; empty shows "Page N". Not shown in Slides or Carousel. Converting to `details` uses it as the summary. | `""` |
| `pageKey` (`page-key`) | `string` | Branches only: unique ID of this page that choices and `start-page` refer to, made of letters, digits, `-` and `_` (e.g. `intro`); other characters make it invalid. In the Branches editor, missing or duplicate keys get a generated `page-…` key. | `""` |
| `branches` | `string` | Branches only: JSON array of choices, e.g. `[{"target":"lab","label":"Go to the lab"}]`; each needs `target`, another page's `page-key`, and `label`, the button text (`""`: the target's label). Choices to missing pages and repeated targets are skipped. Conditions: see "Choice conditions" in the notes. Write `&quot;` for each `"` inside a double-quoted value, or put the value in single quotes and write an apostrophe in a label as `&#39;`. One raw quote of the enclosing kind ends the attribute early; a value that is not valid JSON shows no choices. | `""` |
| `nodeX` (`node-x`) | `number \| undefined` | Branches editor only: horizontal position of this page's node in graph pixels (nodes are up to 200 wide, so space columns about 300 apart). Absent coordinates use a three-column grid; overlapping nodes are shifted on display. | `undefined` |
| `nodeY` (`node-y`) | `number \| undefined` | Branches editor only: vertical position of this page's node in graph pixels (space rows about 150 apart). Absent coordinates use a three-column grid. | `undefined` |
| `thumbnail` | `string` | Editor-generated preview of the page as an image data URI, shown in the Slides thumbnail strip and recaptured each time the page is shown. Omit it when authoring; until it is captured the thumbnail stays blank. | `""` |

**Slots:**
- default: The page content: flow content such as headings, paragraphs, lists, media and widgets.

**Editing config:** `label: Page` · `resize: none` · `definingAsContext: true` · `definingForContent: true` · `content: p \| flow*` · `uninsertable: true`

## Examples
Markup from the package's snippets: the most complete example of each widget variant, and one from each snippet. `…` marks a data URL shortened to its media type. Copy the structure and attribute encoding, then replace the content.

<details>
<summary>Slides: <code>&lt;webwriter-slides&gt;</code></summary>

```html
<webwriter-slides>
    <webwriter-page></webwriter-page>
</webwriter-slides>
```

</details>

<details>
<summary>Carousel: <code>&lt;webwriter-pages type="carousel"&gt;</code></summary>

```html
<webwriter-pages type="carousel">
    <webwriter-page></webwriter-page>
</webwriter-pages>
```

</details>

<details>
<summary>Branching Scenario: <code>&lt;webwriter-branching-scenario&gt;</code></summary>

```html
<webwriter-branching-scenario start-page="start">
    <webwriter-branching-page page-key="start"><p></p></webwriter-branching-page>
</webwriter-branching-scenario>
```

</details>

<details>
<summary>What is WebWriter?: <code>&lt;webwriter-pages&gt;</code></summary>

```html
<webwriter-pages>
  <webwriter-page label="Create">
    <h2>What is WebWriter?</h2>
    <!-- Illustration from the WebWriter widget documentation: editing.svg -->
    <picture style="float: right; width: 44%; max-width: 100%; margin: 0 0 12px 16px;"><img width="360" height="224" alt="An author configures a widget and a learner uses its controls." style="display: block; width: 100%; height: auto;" src="data:image/png;base64,…"></picture>
    <p>WebWriter is a free, open-source editor for interactive learning materials. Bring writing, images, video, tables, and mathematical notation into one document, and add widgets where learners should take part.</p>
    <p>Start with an idea for a lesson. Combine an explanation with media and an activity; work on the material alone or together. No registration is required.</p>
  </webwriter-page>
  <webwriter-page label="Explore">
    <h2>Make room for exploration</h2>
    <!-- Illustration from the WebWriter widget documentation: content.svg -->
    <picture style="float: right; width: 44%; max-width: 100%; margin: 0 0 12px 16px;"><img width="360" height="224" alt="An explanation contains editable text and an interactive activity." style="display: block; width: 100%; height: auto;" src="data:image/png;base64,…"></picture>
    <p>Widgets add activities that learners can explore, answer, and experiment with. The collection spans science, mathematics, languages, history, and more.</p>
    <p>Explore simulations, maps, coding, timelines, and creative tools. Choose an interaction that supports your topic, then place it alongside the text and media learners need.</p>
  </webwriter-page>
  <webwriter-page label="Collaborate">
    <h2>Learn together</h2>
    <!-- Illustration from the WebWriter widget documentation: sharing.svg -->
    <picture style="float: right; width: 44%; max-width: 100%; margin: 0 0 12px 16px;"><img width="360" height="224" alt="Two participants connect to the same interactive widget." style="display: block; width: 100%; height: auto;" src="data:image/png;base64,…"></picture>
    <p>Use WebWriter to work on learning materials alone or with others. In live sessions, learners can participate while you observe their progress in real time.</p>
    <p>Plan how people will take part: what should they explore or answer, and what will you watch for? Connect the activity to the explanation in the same document.</p>
  </webwriter-page>
  <webwriter-page label="Extend">
    <h2>Build your own widgets</h2>
    <!-- Illustration from the WebWriter widget documentation: libraries.svg -->
    <picture style="float: right; width: 44%; max-width: 100%; margin: 0 0 12px 16px;"><img width="360" height="224" alt="Code and image assets connect to an interactive widget." style="display: block; width: 100%; height: auto;" src="data:image/png;base64,…"></picture>
    <p>Developers can extend WebWriter with web components and their preferred library. Begin with a hello widget, then follow the quiz tutorial through rendering, state, and collaboration.</p>
    <p>Have an idea that the existing collection does not cover? Use the widget documentation as a starting point for bringing that interaction into the page.</p>
  </webwriter-page>
</webwriter-pages>
```

</details>

## Snippets
Examples and templates that WebWriter inserts as they are: Slides (`@webwriter/pages/snippets/slides.html`), Carousel (`@webwriter/pages/snippets/carousel.html`), Branching Scenario (`@webwriter/pages/snippets/branching-scenario.html`), What is WebWriter? (`@webwriter/pages/snippets/what-is-webwriter.html`).

*Attributes configure a widget in HTML; properties, methods and events are its JavaScript API. Signals are values a widget publishes; a widget with an id publishes them as `#id[signal]`, which another widget's effect attribute reads. Editing config describes how [WebWriter](https://webwriter.app) treats the widget.*
<!-- webwriter:reference:end -->

---
*Generated with @webwriter/build@1.16.0*

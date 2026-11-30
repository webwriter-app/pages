<!-- webwriter:metadata:start -->
# Pages (`@webwriter/pages@3.2.0`)
[License: MIT](LICENSE) · Version 3.2.0 · `npm install @webwriter/pages`

Present content as slides, tabs, carousels, or branching pages.
<!-- webwriter:metadata:end -->

<!-- webwriter:manual:start -->
`<webwriter-pages>` splits content into pages that readers see one at a time. Choose the view by what readers should do:

- **Tabs** (no `type`): a few named sections read in any order, such as "Task", "Hints", "Solution". Give every page a short `label`; it is the tab text.
- **Slides** (`type="pages"`): an ordered presentation. Readers move by clicking its thumbnails or with the arrow keys; it has no previous/next buttons. Labels are optional; Tabs and the conversion to `details` use them.
- **Carousel** (`type="carousel"`): a compact sequence, such as an image series with one image or video per page.
- **Branches** (`type="branches"`): a branching scenario or choose-your-path story.

### Branching scenarios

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

Shows its `webwriter-page` children one page at a time: as tabs (default), as slides with a thumbnail strip,
as a compact carousel, or as a branching scenario in which readers move only by the choices of each page.
Write only `webwriter-page` children, at least one, in reading order, and pick the view with `type`.
For branching, set `type="branches"` and `start-page`, and give every page a unique `page-key` and its
choices in `branches`; a page without choices is an ending.

Outside Branches, readers also move with the arrow keys and, in fullscreen, by swiping. On paper all pages
print one after another without the controls. A `section` converts to pages (one per nested `section`,
otherwise one page); a page converts to a `details` element with its label as the summary.

| Name (Attribute Name) | Type | Description | Default |
| :-- | :-- | :-- | :-- |
| `type` | `"tabs" \| "pages" \| "carousel" \| "branches"` | `"tabs"`: a tab strip with the page labels; `"pages"`: slides with a thumbnail strip that readers click to move, without previous/next buttons; `"carousel"`: compact previous/next controls over the page; `"branches"`: readers move only by each page's choices. Any other value means `"tabs"`. Older documents may add the deprecated `hide-pagination` to `type="pages"`, which shows Carousel; write `type="carousel"` instead. | `"tabs"` |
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
- `addPage(index)`: Add a page with an empty paragraph after the page at `index` (at the end without it) and show it.
- `duplicatePage(index)`: Insert a copy of the page at `index` after it and show it; the copy has no `page-key`, `node-x` or `node-y`.
- `removeActivePage()`: Remove the currently active page element.
- `removePage(pageIndex)`: Remove the page at `pageIndex` unless it is the only one, together with the choices that lead to it and `start-page` if it named it, and return editor selection to the start of the page shown next.
- `nextPage(backwards, step)`: Show the page `step` pages further on, or back with `backwards`, stopping at the first or last page.

**Editing config:** `label: Pages` · `resize: inline` · `propagateEvents: keydown` · `definingAsContext: true` · `definingForContent: true` · `content: webwriter-page+`

## `WebwriterPage` (`<webwriter-page>`)

One page of a `webwriter-pages` widget, used only as its direct child. It holds ordinary flow content
(headings, paragraphs, lists, tables, media, other widgets) and scrolls when the content is taller than
the page. A page whose only child is an image, picture, video, audio, SVG, canvas, iframe, embed or object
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
<summary>Slides: <code>&lt;webwriter-pages type="pages"&gt;</code></summary>

```html
<webwriter-pages type="pages">
    <webwriter-page></webwriter-page>
</webwriter-pages>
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
<summary>Branching Scenario: <code>&lt;webwriter-pages type="branches"&gt;</code></summary>

```html
<webwriter-pages type="branches" start-page="start">
    <webwriter-page page-key="start" label="Start" node-x="40" node-y="120" branches="[{&quot;target&quot;:&quot;first-path&quot;,&quot;label&quot;:&quot;Explore the first path&quot;},{&quot;target&quot;:&quot;second-path&quot;,&quot;label&quot;:&quot;Explore the second path&quot;}]">
        <h2>Choose a path</h2>
        <p>Each choice opens a different page. Edit these pages and connect their nodes to create your own scenario.</p>
    </webwriter-page>
    <webwriter-page page-key="first-path" label="First path" node-x="340" node-y="40" branches="[{&quot;target&quot;:&quot;start&quot;,&quot;label&quot;:&quot;Start again&quot;}]">
        <h2>The first path</h2>
        <p>Add the content for this path here.</p>
    </webwriter-page>
    <webwriter-page page-key="second-path" label="Second path" node-x="340" node-y="220" branches="[{&quot;target&quot;:&quot;start&quot;,&quot;label&quot;:&quot;Start again&quot;}]">
        <h2>The second path</h2>
        <p>Add the content for this path here.</p>
    </webwriter-page>
</webwriter-pages>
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

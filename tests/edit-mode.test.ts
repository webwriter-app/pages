/// <reference types="mocha" />
import { widgetControls } from "@webwriter/widget/widget-options";
import "mocha/mocha.js";
import { assert } from "chai";
import { getMochaConfig } from "@webwriter/build/test";
import "../src/widgets/webwriter-page";
import "../src/widgets/webwriter-pages";
import "../src/widgets/webwriter-slides";
import "../src/widgets/webwriter-branching-scenario";
import branchingSnippet from "../snippets/branching-scenario.html";
import { WebwriterBoard } from "../src/widgets/webwriter-board";
import boardSnippet from "../snippets/board.html";
import { WebwriterCanvas } from "../src/widgets/webwriter-canvas";
import slidesSnippet from "../snippets/slides.html";
import { drag, frame, items, mount, order, pages, steps, unmountAll, until, visible } from "./helpers";
import { testAspectResize } from "./aspect-resize";
import { ratioFromPageAspectDrag } from "../src/components/page-aspect-resize";
import { transactionOpen } from "@webwriter/widget/transaction";

mocha.setup(getMochaConfig());
testAspectResize();

it("projects board columns and groups without replacing authored cards", async function () {
  const template = document.createElement("template");
  template.innerHTML = boardSnippet;
  const board = template.content.firstElementChild as WebwriterBoard;
  assert.lengthOf(board.children, 1);
  assert.isTrue(board.firstElementChild!.matches("section.ww-board-column"));
  assert.equal(board.firstElementChild!.innerHTML, "<h2></h2>");
  board.setAttribute("role", "document");
  board.innerHTML = '<section class="ww-board-column"><h2>Topic</h2><article class="ww-board-card">A</article></section><section class="ww-board-group"><h2>Group</h2></section>';
  const items = Array.from(board.children);
  document.body.append(board);
  try {
    assert.instanceOf(board, WebwriterBoard);
    await board.updateComplete;
    assert.isFalse(board.classList.contains("ww-board"));
    assert.equal(getComputedStyle(board.querySelector(".ww-board-column")!).backgroundColor, "rgb(255, 255, 255)");
    assert.deepEqual(board.shadowRoot!.querySelector("slot")!.assignedElements(), items);
    assert.equal(getComputedStyle(board).display, "flex");
    assert.equal(getComputedStyle(board).overflowX, "auto");
    assert.equal(getComputedStyle(board).backgroundColor, "rgb(242, 242, 242)");
  } finally {
    board.remove();
  }
});

it("keeps the Board layout state when editor controls and thumbnail states change", async function () {
  const board = new WebwriterBoard();
  document.body.append(board);
  try {
    await board.updateComplete;
    const html = board.outerHTML;
    const controls = () => getComputedStyle(board, "::after").content;
    const states = board.editorStates;
    assert.isTrue(board.matches(":state(ww-structured-layout)"));
    assert.equal(controls(), "none");
    states.add("ww-structural-controls");
    assert.equal(controls(), '""');
    states.delete("ww-structural-controls");
    assert.equal(controls(), "none");
    const copy = board.cloneNode(true) as WebwriterBoard;
    copy.editorStates.add("ww-miniature");
    assert.isTrue(copy.matches(":state(ww-miniature)"));
    assert.isFalse(states.has("ww-miniature"));
    assert.isTrue(states.has("ww-structured-layout"));
    assert.equal(board.outerHTML, html);
    assert.equal(copy.outerHTML, html);
  } finally {
    board.remove();
  }
});

it("frames Board and Canvas blocks and keeps the Canvas grid when idle", async function () {
  const theme = document.createElement("style");
  theme.textContent = "webwriter-canvas { background-repeat: no-repeat }";
  document.head.append(theme);
  const canvas = new WebwriterCanvas();
  const board = new WebwriterBoard();
  document.body.append(canvas, board);
  try {
    for (const widget of [canvas, board]) {
      widget.style.setProperty("--sl-panel-border-width", "1px");
      widget.style.setProperty("--sl-border-radius-medium", "6px");
      await widget.updateComplete;
      assert.equal(getComputedStyle(widget).borderLeftWidth, "1px");
      assert.equal(getComputedStyle(widget).borderRadius, "6px");
      widget.setAttribute("role", "document");
      assert.equal(getComputedStyle(widget).borderLeftWidth, "0px");
      widget.removeAttribute("role");
    }
    assert.include(getComputedStyle(canvas).backgroundImage, "radial-gradient");
    assert.equal(getComputedStyle(canvas).backgroundRepeat, "repeat");
    assert.equal(getComputedStyle(canvas).backgroundPosition, "-10px -10px");
    for (const height of [460, 180]) {
      canvas.style.height = height + "px";
      assert.equal(canvas.offsetHeight, height);
    }
  } finally {
    canvas.remove();
    board.remove();
    theme.remove();
  }
});

it("edits Board structure through its package contract without a host class", async function () {
  const template = document.createElement("template");
  template.innerHTML = boardSnippet;
  const board = template.content.firstElementChild as WebwriterBoard;
  document.body.append(board);
  try {
    await board.updateComplete;
    const editing = board.layoutController.structuralEditing;
    const column = board.firstElementChild as HTMLElement;
    const context = (target: Node) => ({ target, range: null, atBoundary: () => false, canEditRange: () => false, allows: () => true });
    const add = editing.actions(context(column)).find(action => action.id === "add-card")!;
    const paragraph = add.run()!.element;
    paragraph.textContent = "Preserve card";
    const card = paragraph.parentElement!;
    card.setAttribute("data-original", "yes");
    card.append(document.createComment("keep"));
    const group = editing.actions(context(column)).find(action => action.id === "group-new")!;
    const groupHeading = group.run()!.element;
    assert.equal(column.parentElement, groupHeading.parentElement);
    assert.equal(editing.scope(paragraph.firstChild), card);
    assert.equal(editing.presentation?.(card)?.name, "Card 1");
    assert.isNull(editing.inputAction?.(new KeyboardEvent("keydown", {key: "Enter", ctrlKey: true, isComposing: true}), context(card)));
    board.lang = "de";
    await until(() => editing.label === "Pinnwandaktionen", "the board controller follows the document language");
    assert.equal(editing.presentation?.(card)?.name, "Karte 1");
    assert.equal(editing.actions(context(column)).find(action => action.id === "add-card")?.label, "Karte hinzufügen");
    assert.equal(editing.allowsChildren?.(board, Array.from(board.childNodes), true), true);
    assert.equal(editing.allowsChildren?.(board, [document.createElement("p")], true), false);
    const ungroup = editing.actions(context(column)).find(action => action.id === "group-none")!;
    ungroup.run();
    assert.equal(column.parentElement, board);
    assert.isFalse(groupHeading.isConnected);
    assert.equal(card.getAttribute("data-original"), "yes");
    assert.include(card.innerHTML, "<!--keep-->");
    assert.isFalse(board.classList.contains("ww-board"));
  } finally {
    board.remove();
  }
});

it("uses the same widget for full-page editing and standalone reading", async () => {
  const saved = [...document.body.childNodes];
  const priorMode = document.designMode;
  const canvas = new WebwriterCanvas();
  canvas.setAttribute("role", "document");
  const paragraph = document.createElement("p");
  paragraph.textContent = "Keep the original node";
  paragraph.style.cssText = "position:absolute;left:300px;top:200px";
  canvas.append(paragraph);
  document.designMode = "on";
  document.body.replaceChildren(canvas);
  try {
    await canvas.updateComplete;
    const shadow = canvas.shadowRoot!;
    const slot = shadow.querySelector("slot")!;
    const authored = canvas.innerHTML;
    assert.isNull(shadow.querySelector('[part="canvas-controls"]'), "the reader does not run in design mode");
    const originalStyles = slot.getAttribute("style");
    const initialSheets = shadow.adoptedStyleSheets.length;
    let mutations = 0;
    let panning = false;
    const lifetime = new AbortController();
    const viewport = canvas.layoutController.mountViewport({
      signal: lifetime.signal, cameraSlot: slot, layer: shadow, addControl: el => shadow.append(el),
      onChange: () => {}, toggleHand: () => {}, setPanning: active => { panning = active; }, translate: source => source,
      localize: (_element, apply) => apply(), isAuthoredMutation: () => true,
      edit: {
        allows: () => true,
        change: apply => { ++mutations; return apply(); },
        remove: el => el.remove(),
      },
    })!;
    assert.isTrue(viewport.active);
    assert.exists(shadow.querySelector('[name="minimap-toggle"]'));
    assert.equal(viewport.zoom, 1);
    const oldOrigin = viewport.clientPoint(200, 200);
    const wheel = new WheelEvent("wheel", {ctrlKey: true, clientX: 200, clientY: 200, deltaY: -120, cancelable: true});
    assert.isTrue(viewport.handleEvent(wheel));
    assert.isAbove(viewport.zoom, 1);
    const nextOrigin = viewport.clientPoint(200, 200);
    assert.closeTo(nextOrigin.x, oldOrigin.x, .1);
    assert.closeTo(nextOrigin.y, oldOrigin.y, .1);
    assert.equal(canvas.innerHTML, authored, "zoom never edits authored content");
    assert.isTrue(viewport.runViewAction("save-starting-view"));
    assert.exists(canvas.querySelector(".ww-canvas-starting-view"));
    assert.equal(mutations, 1);
    assert.isTrue(viewport.runViewAction("delete-starting-view"));
    assert.equal(canvas.innerHTML, authored);
    assert.strictEqual(canvas.firstElementChild, paragraph);
    window.dispatchEvent(new Event("beforeprint"));
    assert.isAbove(shadow.adoptedStyleSheets.length, initialSheets);
    const pointerDown = new PointerEvent("pointerdown", {button: 1, buttons: 4, pointerId: 7, cancelable: true});
    viewport.handleEvent(pointerDown, {allowStart: false});
    assert.isFalse(pointerDown.defaultPrevented);
    viewport.handleEvent(pointerDown);
    assert.isTrue(pointerDown.defaultPrevented);
    assert.isTrue(panning);
    viewport.handleEvent(new PointerEvent("pointercancel", {pointerId: 7}));
    assert.isFalse(panning);
    viewport.handleEvent(new PointerEvent("pointerdown", {button: 1, buttons: 4, pointerId: 8, cancelable: true}));
    assert.isTrue(panning);
    lifetime.abort();
    assert.isFalse(viewport.active);
    assert.isFalse(panning);
    assert.isFalse(viewport.handleEvent(new WheelEvent("wheel", {ctrlKey: true, deltaY: -120, cancelable: true})));
    assert.equal(slot.getAttribute("style"), originalStyles);
    assert.isNull(shadow.querySelector('[part="canvas-controls"]'));
    assert.equal(shadow.adoptedStyleSheets.length, initialSheets);

    document.designMode = "off";
    canvas.requestUpdate();
    await canvas.updateComplete;
    await frame(2);
    assert.exists(shadow.querySelector('[part="canvas-controls"]'));
    assert.exists(shadow.querySelector('[name="minimap-toggle"]'));
    assert.isTrue(canvas.matches(":state(ww-viewport-reading)"));
    assert.equal(getComputedStyle(document.documentElement).overflow, "clip");
    canvas.remove();
    assert.isFalse(canvas.matches(":state(ww-viewport-reading)"));
    assert.equal(slot.getAttribute("style"), originalStyles);
    document.body.append(canvas);
    await frame(2);
    assert.isTrue(canvas.matches(":state(ww-viewport-reading)"));
    assert.lengthOf(shadow.querySelectorAll('[part="canvas-controls"]'), 1);
    const other = document.createElement("p");
    other.textContent = "The canvas is back in a document.";
    document.body.append(other);
    await frame(2);
    assert.isNull(shadow.querySelector('[part="canvas-controls"]'));
    assert.isFalse(canvas.matches(":state(ww-viewport-reading)"));
    assert.equal(slot.getAttribute("style"), originalStyles);
    assert.strictEqual(canvas.firstElementChild, paragraph);
  } finally {
    document.body.replaceChildren(...saved);
    document.designMode = priorMode;
  }
});

it("projects authored items directly on the full-page canvas", async function () {
  const canvas = new WebwriterCanvas();
  canvas.setAttribute("role", "document");
  const item = canvas.appendChild(document.createElement("p"));
  document.body.append(canvas);
  try {
    await canvas.updateComplete;
    assert.equal(canvas.layoutController.surface, canvas);
    assert.deepEqual(canvas.layoutController.surfaceOptions.grid, { spacing: 20, visible: "always" });
    assert.isTrue(canvas.layoutController.surfaceOptions.resizeHeight);
    assert.deepEqual(canvas.shadowRoot!.querySelector("slot")!.assignedElements(), [item]);
    assert.equal(getComputedStyle(item).position, "absolute");
    assert.equal(getComputedStyle(canvas).overflow, "visible");
    canvas.removeAttribute("role");
    assert.equal(getComputedStyle(canvas).overflow, "auto");
    assert.equal(getComputedStyle(item).position, "absolute");
    assert.equal(item.offsetParent, canvas);
  } finally {
    canvas.remove();
  }
});

describe("<webwriter-pages> in edit mode", function () {
  beforeEach(function () {
    document.designMode = "on";
  });
  afterEach(function () {
    unmountAll();
    document.designMode = "off";
  });

  it("removes the frame only on full-page Pages and Branching Scenario", async function () {
    for (const snippet of [`<webwriter-pages>${pages(1)}</webwriter-pages>`, branchingSnippet]) {
      const widget = await mount(snippet);
      assert.equal(getComputedStyle(widget.activePage).getPropertyValue("--ww-hover-outline").trim(), "none");
      widget.style.setProperty("--sl-panel-border-width", "1px");
      widget.style.setProperty("--sl-panel-border-color", "gray");
      widget.style.setProperty("--sl-border-radius-medium", "6px");
      widget.setAttribute("role", "document");
      await frame(2);
      for (const part of [widget, widget.activePage, widget.shadowRoot!.querySelector('[part="tabs"], .branch-controls')!]) {
        const style = getComputedStyle(part);
        assert.equal(style.borderLeftWidth, "0px", part.localName);
        assert.equal(style.borderTopLeftRadius, "0px", part.localName);
        assert.equal(style.boxShadow, "none", part.localName);
      }
      const tabs = widget.shadowRoot!.querySelector('[part="tabs"]');
      const divider = tabs ?? widget.activePage;
      assert.equal(getComputedStyle(divider).borderBottomWidth, "1px", "shared edge remains visible");
      const bottom = tabs ? widget.activePage : widget.shadowRoot!.querySelector(".branch-controls")!;
      assert.equal(getComputedStyle(bottom).borderBottomWidth, "0px");
      widget.removeAttribute("role");
      await frame(2);
      assert.equal(getComputedStyle(widget.activePage).borderLeftWidth, "1px");
    }
  });

  it("distinguishes tabbed pages and branching scenarios on a full page", async function () {
    const widget = await mount(`<webwriter-pages role="document" contenteditable="">${pages(1)}</webwriter-pages>`);
    widget.style.height = "600px";
    await frame(2);
    assert.equal(widget.layoutController.state?.defaultChild, widget.firstElementChild);
    assert.isNull(widget.layoutController.surface);
    assert.isAbove(widget.activePage.offsetHeight, 500);
    widget.type = "branches";
    await frame(2);
    assert.deepEqual(widget.layoutController.state, { variant: "branches" });
    assert.isNull(widget.layoutController.surface);
    assert.isAbove(widget.activePage.offsetHeight, 500);
  });

  it("offers a responsive full-page editing surface only for Slides", async function () {
    const widget = await mount(`<webwriter-pages type="pages" contenteditable="">${pages(2)}</webwriter-pages>`);
    widget.parentElement!.style.width = "640px";
    await frame(2);
    const first = widget.activePage;
    assert.equal(first.offsetWidth, 640, "embedded deck keeps its natural width");
    widget.setAttribute("role", "document");
    await frame(2);
    assert.deepEqual(widget.layoutController.state, { defaultAttributes: ["type"], surfaceDefaultAttributes: ["thumbnail"] });
    assert.equal(widget.layoutController.surface, first);
    assert.equal(getComputedStyle(first).position, "relative");
    assert.closeTo(first.offsetWidth, 1280, 2, "full-page slide uses stable logical coordinates");
    items<HTMLButtonElement>(widget, "button.page-select")[1].click();
    await frame(2);
    assert.equal(widget.layoutController.surface, widget.children[1]);
    widget.setAttribute("hide-pagination", "");
    assert.strictEqual(widget.layoutController.state, null, "legacy compact slides use Carousel");
    assert.isNull(widget.layoutController.surface);
    widget.type = "tabs";
    await frame(2);
    assert.isNotNull(widget.layoutController.state);
    assert.isNull(widget.layoutController.surface);
    assert.closeTo(widget.activePage.offsetWidth, 640, 2);
  });

  it("keeps embedded Slides in logical coordinates and Pages in flow", async function () {
    const slides = await mount(slidesSnippet);
    slides.parentElement!.style.width = "640px";
    const page = slides.activePage;
    const item = page.appendChild(document.createElement("p"));
    item.style.left = "320px";
    item.textContent = "Quarter";
    await frame(3);
    assert.closeTo(page.offsetWidth, 1280, 3);
    assert.equal(item.offsetParent, page);
    const bounds = page.getBoundingClientRect();
    assert.closeTo(item.getBoundingClientRect().left - bounds.left, bounds.width / 4, 2);
    slides.addPage();
    await frame(2);
    assert.equal(slides.layoutController.surface, slides.lastElementChild);
    assert.isFalse(slides.activePage.hasChildNodes());
    const tabs = await mount(`<webwriter-pages>${pages(1)}</webwriter-pages>`);
    assert.isNull(tabs.layoutController.surface);
  });

  it("inserts a dedicated Slides widget with one editable page and no view selector", async function () {
    const widget = await mount(slidesSnippet);
    assert.equal(widget.localName, "webwriter-slides");
    assert.deepEqual(Object.keys(widgetControls(widget).fields), ["completionIndicators"]);
    assert.equal(widget.childElementCount, 1);
    assert.equal(widget.layoutController.surface, widget.firstElementChild);
    assert.isFalse(widget.hasAttribute("type"));
    assert.deepEqual(widget.layoutController.state?.defaultAttributes, []);
    widget.setAttribute("role", "document");
    await frame(3);
    assert.closeTo(widget.getBoundingClientRect().height, window.innerHeight, 1, "full-page height without editor CSS");
    assert.isAbove(widget.firstElementChild!.getBoundingClientRect().width, 1);
    widget.addPage();
    await frame(2);
    assert.equal(widget.layoutController.surface, widget.lastElementChild);
    assert.isFalse(widget.activePage.hasChildNodes(), "new full-page slides have no placeholder paragraph");
    items<HTMLButtonElement>(widget, "button.page-select")[0].click();
    await frame(2);
    assert.equal(widget.layoutController.surface, widget.firstElementChild);
    const tabs = await mount(`<webwriter-pages>${pages(1)}</webwriter-pages>`);
    const view = tabs.options.type;
    assert.isTrue(view.type === "select" && !view.options?.some(choice => choice.value === "pages" || choice.value === "branches"));
  });

  it("respects the bounds of a single positioned image on a full-page slide", async function () {
    const widget = await mount(`<webwriter-slides role="document"><webwriter-page>
      <img style="position: absolute; width: 120px; height: 80px" alt="Example">
    </webwriter-page></webwriter-slides>`);
    await frame(3);
    const image = widget.querySelector("img")!;
    assert.equal(image.offsetWidth, 120);
    assert.equal(image.offsetHeight, 80);
  });

  it("keeps oversized items from scrolling the slide or its workspace", async function () {
    const widget = await mount(`<webwriter-slides role="document" contenteditable=""><webwriter-page>
      <p style="position: absolute; top: 1800px; left: 2000px">Outside</p>
    </webwriter-page></webwriter-slides>`);
    await frame(3);
    const page = widget.activePage;
    for (const element of [page, widget]) {
      assert.equal(getComputedStyle(element).overflow, "clip");
      element.scrollTo(200, 200);
      assert.equal(element.scrollLeft, 0);
      assert.equal(element.scrollTop, 0);
    }
    assert.equal(getComputedStyle(page).pointerEvents, "auto");
    assert.equal(getComputedStyle(items(widget, '[part="actions"]')[0]).pointerEvents, "auto");
  });

  it("fits full-page Slides with previews below when possible and on the left when that fits a larger slide", async function () {
    const widget = await mount(`<webwriter-slides role="document" contenteditable="">${pages(4)}</webwriter-slides>`);
    const page = widget.activePage;
    const pane = items(widget, '[part="actions"]')[0];
    const thumb = items(widget, ".page-thumb")[0];
    for (const [width, height, ratio, side] of [
      [300, 560, 16 / 9, false], [720, 880, 4 / 3, false], [960, 400, 16 / 9, true],
      [960, 630, 16 / 9, false], [1600, 440, 16 / 9, true],
      [960, 757, 16 / 9, false], [960, 757, 9 / 16, true], [2100, 1060, 16 / 9, false],
    ] as const) {
      widget.parentElement!.style.width = `${width}px`;
      widget.style.height = `${height}px`;
      widget.pageAspectRatio = ratio;
      await frame(3);
      const host = widget.getBoundingClientRect();
      const slide = page.getBoundingClientRect();
      const preview = thumb.getBoundingClientRect();
      const strip = pane.getBoundingClientRect();
      const size = `${width} × ${height} at ${ratio}`;
      assert.closeTo(slide.width / slide.height, ratio, 0.01, size);
      assert.closeTo(preview.width / preview.height, ratio, 0.02, size);
      assert.closeTo(page.offsetWidth, 1280, 2, "logical canvas width");
      const centerLeft = host.left + (host.width - slide.width) / 2;
      const centerTop = host.top + (host.height - slide.height) / 2;
      assert.closeTo(slide.left, side ? Math.max(centerLeft, host.left + strip.width + 16) : centerLeft, 1, size);
      assert.closeTo(slide.top, side ? centerTop : Math.min(centerTop, host.bottom - strip.height - slide.height - 16), 1, size);
      assert.isAtMost(strip.bottom, host.bottom + 1, size);
      assert.isAtMost(slide.right, host.right);
      assert.isTrue(side ? strip.right < slide.left : strip.top > slide.bottom, size);
      assert.isAtMost(widget.scrollHeight, widget.clientHeight + 1, size);
      assert.isAtMost(widget.scrollWidth, widget.clientWidth + 1, size);
    }
  });

  it("grows full-page Slides previews and their pane up to a limit on either axis", async function () {
    const widget = await mount(`<webwriter-slides role="document" contenteditable="">${pages(4)}</webwriter-slides>`);
    const pane = items(widget, '[part="actions"]')[0];
    const thumb = items(widget, ".page-thumb")[0];
    for (const axis of ["height", "width"] as const) {
      const sizes = axis === "height" ? [512, 680, 860, 1050] : [800, 1040, 1440, 1900];
      const measurements = [];
      for (const size of sizes) {
        widget.parentElement!.style.width = (axis === "width" ? size : 640) + "px";
        widget.style.height = (axis === "height" ? size : 340) + "px";
        await frame(3);
        measurements.push([thumb.getBoundingClientRect()[axis], pane.getBoundingClientRect()[axis]]);
      }
      for (const [index, name] of ["thumbnail", "pane"].entries()) {
        const [small, medium, large, capped] = measurements.map(rect => rect[index]);
        assert.isBelow(small, medium, name + " " + axis);
        assert.isBelow(medium, large, name + " " + axis);
        assert.closeTo(large, capped, 1, name + " " + axis);
      }
    }
  });

  describe("page aspect ratio", function () {
    const separator = (widget: Element) => items<HTMLElement>(widget, ".page-aspect-handle")[0];
    const stage = (widget: Element) => items<HTMLElement>(widget, ".page-stage")[0];
    const pointer = (target: EventTarget, type: string, x: number, y: number) => target.dispatchEvent(new PointerEvent(type, {
      pointerId: 73, pointerType: "mouse", button: 0, clientX: x, clientY: y, bubbles: true, composed: true, cancelable: true,
    }));
    const begin = (handle: HTMLElement) => {
      const rect = handle.getBoundingClientRect();
      const point = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      pointer(handle, "pointerdown", point.x, point.y);
      return point;
    };
    const arrow = (handle: HTMLElement, key: string) => handle.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, composed: true, cancelable: true }));

    it("keeps optional orientation defaults exact and confines the override to shadow sizing", async function () {
      const widget = await mount(`<webwriter-pages contenteditable="">${pages(2)}</webwriter-pages>`);
      widget.parentElement!.style.width = "720px";
      await frame(2);
      assert.isFalse(widget.hasAttribute("page-aspect-ratio"));
      assert.isTrue(widget.options.resetPageAspectRatio.disabled);
      let rect = stage(widget).getBoundingClientRect();
      assert.closeTo(rect.width / rect.height, 16 / 9, 0.001);
      widget.orientation = "portrait";
      await widget.updateComplete;
      rect = stage(widget).getBoundingClientRect();
      assert.closeTo(rect.width / rect.height, 9 / 16, 0.001);
      widget.setAttribute("page-aspect-ratio", "1.25");
      await widget.updateComplete;
      rect = stage(widget).getBoundingClientRect();
      assert.closeTo(rect.width / rect.height, 1.25, 0.001);
      assert.isFalse(widget.options.resetPageAspectRatio.disabled);
      assert.isFalse(widget.hasAttribute("style"), "no authored sizing styles");
      assert.equal(items<HTMLElement>(widget, ".pages-layout")[0].style.getPropertyValue("--_page-ratio"), "1.25");
      for (const [value, expected] of [["0.1", 0.5], ["5", 3], ["invalid", 9 / 16]] as const) {
        widget.setAttribute("page-aspect-ratio", value);
        await widget.updateComplete;
        rect = stage(widget).getBoundingClientRect();
        assert.closeTo(rect.width / rect.height, expected, 0.001);
      }
      await widget.resetPageAspectRatio();
      assert.isFalse(widget.hasAttribute("page-aspect-ratio"));
      assert.isTrue(widget.options.resetPageAspectRatio.disabled);
    });

    it("previews a seam drag without an attribute and saves its ratio in one transaction", async function () {
      const widget = await mount(`<webwriter-pages contenteditable="">${pages(2)}</webwriter-pages>`);
      widget.parentElement!.style.width = "720px";
      await frame(2);
      const initial = stage(widget).getBoundingClientRect(), handle = separator(widget), start = begin(handle);
      const recorder = steps(widget);
      pointer(window, "pointermove", start.x, start.y + 60);
      await frame(2);
      assert.isFalse(widget.hasAttribute("page-aspect-ratio"));
      const preview = stage(widget).getBoundingClientRect();
      assert.isAbove(preview.height, initial.height, "dragging the bottom edge down makes the page taller");
      const expected = ratioFromPageAspectDrag({ ratio: 16 / 9, width: initial.width, height: initial.height }, 60);
      assert.closeTo(preview.width / preview.height, expected, 0.001);
      pointer(window, "pointerup", start.x, start.y + 60);
      await frame(3);
      assert.equal(widget.pageAspectRatio, expected);
      assert.equal(widget.getAttribute("page-aspect-ratio"), String(expected));
      await until(() => recorder.log.length === 2, "ratio capture closes its transaction");
      assert.deepEqual(recorder.stop(), ["start", "end"]);
      assert.isFalse(handle.hasAttribute("data-resizing"));
    });

    it("cancels Escape, remote ratio changes, layout and edit-mode changes without overwriting authored values", async function () {
      this.timeout(10000);
      const widget = await mount(`<webwriter-pages contenteditable="">${pages(2)}</webwriter-pages>`);
      widget.parentElement!.style.width = "720px";
      await frame(2);
      const resize = async () => {
        const start = begin(separator(widget));
        pointer(window, "pointermove", start.x, start.y + 60);
        await frame(2);
        return start;
      };
      let start = await resize();
      const recorder = steps(widget);
      assert.isTrue(separator(widget).hasAttribute("data-resizing"));
      const escape = new KeyboardEvent("keydown", { key: "Escape", bubbles: true, composed: true, cancelable: true });
      let reachedEditor = false;
      const seenByEditor = () => { reachedEditor = true; };
      document.addEventListener("keydown", seenByEditor, { capture: true });
      try {
        document.body.dispatchEvent(escape);
      } finally {
        document.removeEventListener("keydown", seenByEditor, { capture: true });
      }
      assert.isTrue(escape.defaultPrevented);
      assert.isFalse(reachedEditor, "Escape during a drag should not reach the editor");
      pointer(window, "pointermove", start.x, start.y + 90);
      pointer(window, "pointerup", start.x, start.y + 90);
      await frame(2);
      assert.isFalse(separator(widget).hasAttribute("data-resizing"));
      assert.isEmpty(recorder.stop(), "Escape and pointer release create no undo step");
      assert.isFalse(widget.hasAttribute("page-aspect-ratio"));
      assert.closeTo(stage(widget).getBoundingClientRect().width / stage(widget).getBoundingClientRect().height, 16 / 9, 0.001);
      start = await resize();
      widget.setAttribute("page-aspect-ratio", "1.25");
      await widget.updateComplete;
      pointer(window, "pointerup", start.x, start.y + 60);
      await frame(2);
      assert.equal(widget.pageAspectRatio, 1.25, "remote ratio survives release");
      start = await resize();
      widget.type = "pages";
      await widget.updateComplete;
      pointer(window, "pointerup", start.x, start.y + 60);
      await frame(2);
      assert.equal(widget.pageAspectRatio, 1.25, "layout change cancels");
      start = await resize();
      document.designMode = "off";
      widget.contentEditable = "false";
      await until(() => !separator(widget), "handle removed outside edit mode");
      pointer(window, "pointerup", start.x, start.y + 60);
      await frame(2);
      assert.equal(widget.pageAspectRatio, 1.25, "mode change cancels");
    });

    it("holds the extra 16:9 snap step and shows a rounded fraction only during dragging", async function () {
      const widget = await mount(`<webwriter-pages contenteditable="">${pages(1)}</webwriter-pages>`);
      widget.parentElement!.style.width = "720px";
      await frame(2);
      const handle = separator(widget), start = begin(handle);
      pointer(window, "pointermove", start.x, start.y + 13);
      await frame(2);
      assert.equal(items(widget, ".page-aspect-label")[0].textContent, "16:9");
      const rect = stage(widget).getBoundingClientRect();
      assert.closeTo(rect.width / rect.height, 16 / 9, 0.001, "extra snap range holds the exact default");
      assert.isFalse(widget.hasAttribute("page-aspect-ratio"), "snapping remains a local preview");
      pointer(window, "pointerup", start.x, start.y + 13);
      await frame(2);
      assert.isEmpty(items(widget, ".page-aspect-label"));
      assert.isFalse(widget.hasAttribute("page-aspect-ratio"), "unchanged snapped ratio needs no authored edit");
      widget.pageAspectRatio = 4 / 3;
      await widget.updateComplete;
      const second = begin(handle);
      pointer(window, "pointermove", second.x, second.y - 4);
      await frame(2);
      assert.equal(items(widget, ".page-aspect-label")[0].textContent, "4:3");
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
      await frame(2);
      assert.isEmpty(items(widget, ".page-aspect-label"));
    });

    it("uses keyboard steps and limits, and resets to the exact current orientation", async function () {
      const widget = await mount(`<webwriter-pages contenteditable="" page-aspect-ratio="2">${pages(1)}</webwriter-pages>`);
      const handle = separator(widget);
      assert.equal(handle.getAttribute("role"), "separator");
      assert.equal(handle.getAttribute("aria-orientation"), "horizontal");
      assert.equal(handle.getAttribute("aria-valuemin"), "0.5");
      assert.equal(handle.getAttribute("aria-valuemax"), "3");
      arrow(handle, "ArrowDown");
      await widget.updateComplete;
      assert.equal(widget.pageAspectRatio, 1.95);
      assert.equal(handle.getAttribute("aria-valuenow"), "1.95");
      arrow(handle, "ArrowUp"); await widget.updateComplete; assert.equal(widget.pageAspectRatio, 2);
      arrow(handle, "Home"); await widget.updateComplete; assert.equal(widget.pageAspectRatio, 0.5);
      arrow(handle, "End"); await widget.updateComplete; assert.equal(widget.pageAspectRatio, 3);
      widget.orientation = "portrait";
      await widget.updateComplete;
      await until(() => !transactionOpen(widget), "keyboard capture finished");
      const recorder = steps(widget);
      await widget.resetPageAspectRatio();
      assert.deepEqual(recorder.stop(), ["start", "end"]);
      assert.isFalse(widget.hasAttribute("page-aspect-ratio"));
      const rect = stage(widget).getBoundingClientRect();
      assert.closeTo(rect.width / rect.height, 9 / 16, 0.001);
    });

    it("places the separator across the bottom in every layout, including wide RTL Slides", async function () {
      this.timeout(10000);
      const widget = await mount(`<webwriter-pages type="pages" contenteditable="" page-aspect-ratio="1.5" dir="rtl">${pages(2)}</webwriter-pages>`);
      for (const [type, width] of [["pages", 1280], ["pages", 720], ["carousel", 720], ["tabs", 720], ["branches", 720]] as const) {
        widget.type = type;
        widget.parentElement!.style.width = `${width}px`;
        await widget.updateComplete;
        const handle = separator(widget), rect = stage(widget).getBoundingClientRect();
        const edge = handle.getBoundingClientRect();
        assert.equal(handle.getAttribute("aria-orientation"), "horizontal");
        assert.closeTo(edge.bottom, rect.bottom, 1);
        assert.closeTo(edge.width, rect.width, 1);
        assert.isBelow(edge.height, rect.height);
      }
      document.designMode = "off";
      widget.contentEditable = "false";
      await until(() => !separator(widget), "read mode has no seam");
    });

    it("updates preview cards, fullscreen fitting and captures after a persisted ratio change", async function () {
      this.timeout(10000);
      const widget = await mount(`<webwriter-pages type="pages" contenteditable="">${pages(2)}</webwriter-pages>`);
      widget.parentElement!.style.width = "720px";
      const page = widget.activePage;
      const previous = page.thumbnail;
      widget.pageAspectRatio = 1.25;
      await widget.updateComplete;
      await frame(2);
      for (const card of items(widget, ".page-thumb, .add-page")) {
        const rect = card.getBoundingClientRect();
        assert.closeTo(rect.width / rect.height, 1.25, 0.01, `${card.className} follows the custom ratio`);
      }
      await until(() => page.thumbnail && page.thumbnail !== previous, "new ratio capture");
      const image = new Image();
      image.src = page.thumbnail;
      await image.decode();
      assert.closeTo(image.naturalWidth / image.naturalHeight, 1.25, 0.01);
      widget.classList.add("ww-fullscreen");
      widget.style.cssText = "width:1000px;height:650px;";
      await frame(2);
      const rect = stage(widget).getBoundingClientRect();
      assert.closeTo(rect.width / rect.height, 1.25, 0.01);
      assert.isAtMost(rect.width, 1000);
      assert.isAtMost(rect.height, 650);
    });
  });

  it("keeps navigation visible while Pages and Slides edit controls are idle", async function () {
    for (const tag of ["webwriter-pages", "webwriter-slides"]) {
      const widget = await mount("<" + tag + ' contenteditable="">' + pages(2) + "</" + tag + ">");
      widget.style.pointerEvents = "none";
      document.getSelection()!.removeAllRanges();
      await frame(2);
      const add = items(widget, ".add-page")[0];
      const select = items(widget, ".page-select")[0];
      assert.equal(getComputedStyle(add).opacity, "0", tag);
      assert.equal(getComputedStyle(select).opacity, "1", tag);
      document.getSelection()!.setPosition(widget.activePage.firstElementChild!, 0);
      await until(() => getComputedStyle(add).opacity === "1", tag + " reveals controls");
      widget.remove();
    }
  });

  it("shows authors the controls while the arrow keys do not navigate", async function () {
    const widget = await mount(`<webwriter-pages type="pages" contenteditable="">${pages(3)}</webwriter-pages>`);
    document.getSelection()!.setPosition(widget.activePage.firstElementChild!, 0);
    await frame(2);
    const controls = items(widget, "sl-icon-button[data-ww-can]");
    assert.isTrue(controls.every(visible) && controls.length === 1, "active page controls");
    assert.isTrue(visible(items(widget, ".add-page")[0]), "add card");
    assert.equal(items(widget, "[data-ww-drag]").length, 3, "drag markers");
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }));
    assert.equal(widget.activePageIndex, 0);
  });

  it("places the caret at the start of the active slide when entering fullscreen", async function () {
    const widget = await mount(`<webwriter-pages type="pages" contenteditable="">${pages(2)}</webwriter-pages>`);
    items<HTMLButtonElement>(widget, ".page-select")[1].click();
    await widget.updateComplete;
    const text = widget.activePage.querySelector("p")!.firstChild!;
    const selection = document.getSelection()!;
    selection.setPosition(text, 3);
    let fullscreen = true;
    Object.defineProperty(widget, "isFullscreen", { configurable: true, get: () => fullscreen });
    widget.dispatchEvent(new Event("fullscreenchange"));
    await until(() => selection.anchorNode === text && selection.anchorOffset === 0, "caret moves to the active slide start");
    assert.isTrue(selection.isCollapsed);
    assert.equal(widget.activePageIndex, 1);

    selection.setPosition(text, 3);
    fullscreen = false;
    widget.dispatchEvent(new Event("fullscreenchange"));
    await widget.updateComplete;
    assert.equal(selection.anchorOffset, 3, "leaving fullscreen preserves a later caret position");
  });

  it("selects the whole first element on fullscreen entry when it is a structural or atomic block", async function () {
    const firstBlocks = [
      "<ul><li>List item</li></ul>",
      "<table><tbody><tr><td>Cell</td></tr></tbody></table>",
      "<figure><img alt='Picture'><figcaption>Caption</figcaption></figure>",
      "<section><p>Nested text</p></section>",
      "<p contenteditable='false'>Locked paragraph</p>",
    ];
    for (const markup of firstBlocks) {
      const widget = await mount(`<webwriter-pages type="pages" contenteditable=""><webwriter-page><!--leading comment-->${markup}<p>Later text</p></webwriter-page></webwriter-pages>`);
      const page = widget.activePage, first = page.firstElementChild!;
      const selection = document.getSelection()!;
      selection.setPosition(page.lastElementChild!.firstChild!, 2);
      Object.defineProperty(widget, "isFullscreen", { configurable: true, get: () => true });
      widget.dispatchEvent(new Event("fullscreenchange"));
      await widget.updateComplete;
      const { startContainer, endContainer, startOffset, endOffset } = selection.getRangeAt(0);
      assert.equal(startContainer, page);
      assert.equal(endContainer, page);
      assert.equal(page.childNodes[startOffset], first);
      assert.equal(endOffset, startOffset + 1);
      unmountAll();
    }
  });

  it("can add pages from Carousel and switch to the Slides preview pane", async function () {
    const widget = await mount(`<webwriter-pages type="carousel" contenteditable="true">${pages(2)}</webwriter-pages>`);
    const add = items<HTMLButtonElement>(widget, ".slide-controls-overlay .overlay-add-page")[0];
    assert.equal(add.getAttribute("aria-label"), "Add page");
    add.click();
    await until(() => widget.children.length === 3 && widget.activePageIndex === 2);
    assert.equal(items(widget, ".page-thumb").length, 0);
    widget.type = "pages";
    await widget.updateComplete;
    assert.equal(widget.getAttribute("type"), "pages");
    assert.equal(items(widget, ".page-thumb").length, 3);
    assert.equal(items(widget, ".slide-controls-overlay").length, 0);
  });

  it("keeps thumbnails and their select buttons on the tab order for the keyboard", async function () {
    const widget = await mount(`<webwriter-pages type="pages" contenteditable="">${pages(3)}</webwriter-pages>`);
    await until(() => items(widget, ".page-thumb").every(thumb => thumb.tabIndex === 0), "thumbs focusable");
    const buttons = items<HTMLButtonElement>(widget, "button.page-select");
    buttons[1].click();
    await until(() => widget.activePageIndex === 1, "button selects");
    assert.deepEqual(order(widget), ["s1", "s2", "s3"]);
  });

  it("keeps native shadow focus and the document range when adding through a control", async function () {
    const widget = await mount(`<webwriter-pages contenteditable="">${pages(2)}</webwriter-pages>`);
    const selection = document.getSelection()!;
    const text = widget.children[0].querySelector("p")!.firstChild!;
    selection.setPosition(text, 2);
    const add = items<HTMLButtonElement>(widget, ".add-page")[0];
    add.focus();
    const before = selection.getRangeAt(0).cloneRange();
    add.click();
    await widget.updateComplete;
    assert.equal(widget.children.length, 3);
    assert.equal(widget.shadowRoot!.activeElement, add, "control stays focused for editor capture");
    assert.equal(selection.anchorNode, before.startContainer, "no authored caret overrides capture");
    assert.equal(selection.anchorOffset, before.startOffset);
    add.blur();
    widget.addPage();
    assert.equal(selection.anchorNode, widget.activePage.firstElementChild, "external add action starts in the new page");
    assert.equal(selection.anchorOffset, 0);
  });

  it("turns preview and add cards portrait and refreshes the active thumbnail after an orientation change", async function () {
    this.timeout(10000);
    const widget = await mount(`<webwriter-pages type="pages" contenteditable="">${pages(2)}</webwriter-pages>`);
    widget.parentElement!.style.width = "720px";
    const page = widget.querySelector("webwriter-page")!;
    const previous = page.getAttribute("thumbnail");
    widget.orientation = "portrait";
    await widget.updateComplete;
    await frame(2);
    for(const card of items(widget, ".page-thumb, .add-page")) {
      const rect = card.getBoundingClientRect();
      assert.closeTo(rect.width / rect.height, 9 / 16, 0.01);
    }
    await until(() => page.getAttribute("thumbnail") && page.getAttribute("thumbnail") !== previous, "portrait capture updated");
    const image = new Image();
    image.src = page.getAttribute("thumbnail")!;
    await image.decode();
    assert.closeTo(image.naturalWidth / image.naturalHeight, 9 / 16, 0.01, "new capture follows the changed orientation");
  });

  it("joins the active tab to a full-width grey pane and keeps the add tab beside the row", async function () {
    const widget = await mount(`<webwriter-pages type="tabs" contenteditable="">${pages(24)}</webwriter-pages>`);
    const pane = items(widget, '[part="tabs"]')[0];
    const scroller = items(widget, ".page-tabs-wrapper")[0];
    const add = items(widget, ".add-page")[0];
    assert.equal(scroller.nextElementSibling, add, "add tab follows the row");
    assert.equal(getComputedStyle(items(widget, ".controls-rows")[0]).borderWidth, "0px", "no separate pagination box");
    for (const width of [300, 720, 1100]) {
      widget.parentElement!.style.width = `${width}px`;
      await frame(2);
      const host = widget.getBoundingClientRect();
      const header = pane.getBoundingClientRect();
      const page = widget.activePage.getBoundingClientRect();
      const active = items(widget, ".page-tab.active")[0];
      const inactive = items(widget, ".page-tab:not(.active)")[0];
      assert.closeTo(header.width, host.width, 1, `full pane width at ${width}`);
      assert.closeTo(header.bottom, page.top + 1, 1, `pane joins page at ${width}`);
      assert.isBelow(header.height, 100, `shallow pane at ${width}`);
      assert.equal(getComputedStyle(active).backgroundColor, getComputedStyle(widget).backgroundColor, "active tab matches page surface");
      assert.equal(getComputedStyle(active).borderTopColor, getComputedStyle(pane).borderTopColor, "neutral active border");
      assert.equal(getComputedStyle(inactive).backgroundColor, "rgba(0, 0, 0, 0)");
      assert.equal(getComputedStyle(inactive).borderTopColor, "rgba(0, 0, 0, 0)");
      assert.closeTo(active.getBoundingClientRect().bottom, page.top, 1, "active tab connects to page");
      assert.equal(getComputedStyle(add).borderBottomLeftRadius, "0px", "tab-shaped add button");
      assert.closeTo(add.getBoundingClientRect().bottom, active.getBoundingClientRect().bottom, 1, "plus tab shares the tab baseline");
      assert.isAtLeast(add.getBoundingClientRect().left, scroller.getBoundingClientRect().right, "add tab stays outside scroller");
      const tops = items(widget, ".page-tab").map(tab => tab.getBoundingClientRect().top);
      assert.isTrue(tops.every(top => Math.abs(top - tops[0]) < 1), "tabs remain on one row");
    }
    scroller.scrollLeft = scroller.scrollWidth;
    assert.isAbove(scroller.scrollLeft, 0, "overflowed tabs can scroll");
    add.click();
    await widget.updateComplete;
    assert.equal(widget.activePageIndex, 24, "add tab appends a new page");
  });

  it("gives fewer tabs wider minimums while keeping a readable floor for long lists", async function () {
    const widget = await mount(`<webwriter-pages contenteditable="">${pages(2)}</webwriter-pages>`);
    const minimum = () => parseFloat(getComputedStyle(items(widget, ".page-tab")[0]).minInlineSize);
    widget.parentElement!.style.width = "720px";
    await frame(2);
    const few = minimum();
    assert.isAtLeast(few, 180, "few tabs have generous minimums");
    widget.insertAdjacentHTML("beforeend", pages(3));
    await until(() => items(widget, ".page-tab").length === 5);
    await frame(2);
    const medium = minimum();
    assert.isBelow(medium, few, "minimum shrinks with more tabs");
    widget.parentElement!.style.width = "520px";
    await frame(2);
    assert.isBelow(minimum(), medium, "minimum responds to available space");
    widget.insertAdjacentHTML("beforeend", pages(15));
    await until(() => items(widget, ".page-tab").length === 20);
    await frame(2);
    assert.closeTo(minimum(), 80, 1, "long lists stop shrinking at the floor");
    const scroller = items<HTMLElement>(widget, ".page-tabs-wrapper")[0];
    assert.isAbove(scroller.scrollWidth, scroller.clientWidth, "long lists scroll");
  });

  it("overlays controls only on the active preview and reveals them on keyboard focus", async function () {
    const widget = await mount(`<webwriter-pages type="pages" contenteditable="">${pages(3)}</webwriter-pages>`);
    const thumbs = items(widget, ".page-thumb");
    assert.equal(thumbs[0].querySelectorAll(".duplicate-btn, .remove-btn").length, 1);
    assert.equal(thumbs[1].querySelectorAll(".duplicate-btn, .remove-btn").length, 0);
    assert.equal(getComputedStyle(thumbs[0].querySelector(".page-options")!).position, "absolute");
    assert.equal(getComputedStyle(thumbs[1].querySelector(".page-number")!).opacity, "0.5");
    const select = thumbs[1].querySelector<HTMLButtonElement>(".page-select")!;
    select.focus();
    select.click();
    await widget.updateComplete;
    assert.equal(thumbs[0].querySelectorAll(".duplicate-btn, .remove-btn").length, 0);
    assert.equal(thumbs[1].querySelectorAll(".duplicate-btn, .remove-btn").length, 1);
    assert.equal(getComputedStyle(thumbs[1].querySelector(".page-number")!).opacity, "1");
    assert.equal(getComputedStyle(thumbs[1].querySelector("sl-icon-button")!).opacity, "1");
  });

  it("overlays a circular remove button without a duplicate control in both layouts", async function () {
    const widget = await mount(`<webwriter-pages contenteditable="">${pages(3)}</webwriter-pages>`);
    document.getSelection()!.setPosition(widget.activePage.firstElementChild!, 0);
    await frame(2);
    widget.parentElement!.style.width = "720px";
    for (const type of ["tabs", "pages"] as const) {
      widget.type = type;
      await widget.updateComplete;
      await frame(2);
      assert.isNull(widget.shadowRoot!.querySelector(".duplicate-btn"), "duplicate is an action only");
      assert.property(widget.options, "duplicateActivePage", "duplicate action remains available");
      const card = items(widget, type === "tabs" ? ".page-tab.active" : ".page-thumb.active")[0];
      const remove = card.querySelector<HTMLElement>(".remove-btn")!;
      await until(() => remove.shadowRoot?.querySelector('[part="base"]'), "action button ready");
      const box = card.getBoundingClientRect();
      const close = remove.getBoundingClientRect();
      const style = getComputedStyle(remove, "::before");
      if (type === "tabs") {
        const label = items(widget, ".page-label-input")[0].getBoundingClientRect();
        assert.closeTo(close.top + close.height / 2, label.top + label.height / 2, 1.1, "remove aligns with label");
        assert.closeTo(box.right - close.right, 5, 1, "remove overlays the tab's end");
        assert.equal(style.backgroundColor, "rgba(255, 255, 255, 0.5)", "half-transparent background");
        remove.style.display = "none";
        assert.closeTo(card.getBoundingClientRect().width, box.width, 0.1, "remove reserves no tab width");
        assert.closeTo(items(widget, ".page-label-input")[0].getBoundingClientRect().width, label.width, 0.1, "remove reserves no label width");
        remove.style.removeProperty("display");
      } else {
        assert.isBelow(close.top, box.top, "preview remove overlaps top");
        assert.isAbove(close.bottom, box.top, "preview remove crosses top");
        assert.closeTo(close.left + close.width / 2, box.right, 1.5, "remove centered on preview edge");
        assert.equal(style.backgroundColor, "rgb(255, 255, 255)", "white preview button surface");
      }
      assert.equal(style.borderRadius, "50%", "circular background");
      const base = remove.shadowRoot!.querySelector<HTMLElement>('[part="base"]')!;
      const rect = base.getBoundingClientRect();
      assert.closeTo(rect.width, rect.height, 1, "round target");
      assert.isAtLeast(rect.width, 24, "usable target");
      const hit = widget.shadowRoot!.elementFromPoint(rect.left + rect.width / 2, rect.top + 2);
      assert.isTrue(hit === remove, "overlay remains clickable");
    }
  });

  it("keeps the last page's remove button visible and disabled in both layouts", async function () {
    const widget = await mount(`<webwriter-pages contenteditable="">${pages(1)}</webwriter-pages>`);
    document.getSelection()!.setPosition(widget.activePage.firstElementChild!, 0);
    await frame(2);
    for (const type of ["tabs", "pages"] as const) {
      widget.type = type;
      await widget.updateComplete;
      const remove = items<any>(widget, ".remove-btn")[0];
      assert.isTrue(visible(remove), "remove button remains visible");
      assert.isTrue(remove.disabled, "last page cannot be removed");
      remove.click();
      widget.removePage(0);
      assert.equal(widget.querySelectorAll("webwriter-page").length, 1, "last page survives");
    }
    widget.addPage();
    await widget.updateComplete;
    assert.isFalse(items<any>(widget, ".remove-btn")[0].disabled, "remove is enabled after adding a page");
  });

  for (const type of ["tabs", "pages"]) {
    it(`places selection at the surviving page's start after removal in ${type}`, async function () {
      const cases = [
        {html: '<h2><strong>Start here</strong></h2><p>Later</p>', caret: "strong", text: true},
        {html: '<section><p>Nested start</p></section>', caret: "p", text: true},
        {html: '<p><br></p>', caret: "p", text: false},
        {html: '<p><strong></strong></p>', caret: "p", text: false},
        {html: '<p><img alt="Inline image">Text</p>', caret: "p", text: false},
        {html: '<!--keep-->\n<img alt="First"><p>Later text</p>', element: "img"},
        {html: '<figure><img alt="First"><figcaption>Caption</figcaption></figure>', element: "figure"},
        {html: '<div contenteditable="false">Locked</div><p>Later text</p>', element: "div"},
        {html: '', caret: "webwriter-page", text: false},
      ];
      for (const entry of cases) {
        const widget = await mount(`<webwriter-pages type="${type}" contenteditable=""><webwriter-page><p>Remove me</p></webwriter-page><webwriter-page>${entry.html}</webwriter-page></webwriter-pages>`);
        const surviving = widget.children[1];
        items<HTMLElement>(widget, ".remove-btn")[0].click();
        await until(() => document.getSelection()?.anchorNode && surviving.contains(document.getSelection()!.anchorNode), "selection enters surviving page");
        const selection = document.getSelection()!;
        assert.equal(widget.activePage, surviving, "surviving page is active");
        if (entry.element) {
          const range = selection.getRangeAt(0);
          assert.equal(range.cloneContents().firstElementChild?.localName, entry.element, "first element is selected rather than later text");
          assert.equal(range.endOffset - range.startOffset, 1);
        } else {
          const container = entry.caret === "webwriter-page" ? surviving : surviving.querySelector(entry.caret!)!;
          assert.equal(selection.anchorNode, entry.text ? container.firstChild : container);
          assert.equal(selection.anchorOffset, 0, "caret at start");
          assert.isTrue(selection.isCollapsed);
        }
        unmountAll();
      }
      const widget = await mount(`<webwriter-pages type="${type}" contenteditable="">${pages(2)}</webwriter-pages>`);
      widget.nextPage();
      await widget.updateComplete;
      widget.removeActivePage();
      const first = widget.firstElementChild!.querySelector("p")!.firstChild;
      await until(() => document.getSelection()?.anchorNode === first, "removing the last page selects the previous page start");
      assert.equal(document.getSelection()!.anchorOffset, 0);
      assert.equal(widget.activePageIndex, 0);
    });
  }

  it("keeps placeholder labels outside document editing while preserving the title input", async function () {
    const widget = await mount(`<webwriter-pages contenteditable="">${pages(2)}</webwriter-pages>`);
    const pane = items(widget, '[part="tabs"]')[0];
    const placeholder = items<HTMLElement>(widget, ".page-label-placeholder")[0];
    const field = items<HTMLInputElement>(widget, ".page-label-input")[0];
    assert.equal(pane.contentEditable, "false", "toolbar is excluded from document editing");
    assert.equal(placeholder.closest("[contenteditable]")?.getAttribute("contenteditable"), "false", "fallback label stays in the private toolbar");
    assert.equal(getComputedStyle(pane).userSelect, "none", "toolbar text cannot be selected");
    assert.equal(getComputedStyle(field).userSelect, "text", "native title selection remains available");
    field.focus();
    field.setSelectionRange(99, 99);
    assert.equal(field.selectionStart, 0, "empty placeholder offers only the empty input position");
    field.value = "Editable title";
    field.dispatchEvent(new InputEvent("input", { bubbles: true, composed: true }));
    field.setSelectionRange(0, field.value.length);
    assert.equal(field.selectionEnd, 14, "authored title can still be selected");
    assert.equal(widget.children[0].getAttribute("label"), "Editable title");
  });

  it("edits plaintext tab labels, auto-sizes the input, and follows external label changes", async function () {
    const widget = await mount(`<webwriter-pages type="tabs" contenteditable="">${pages(3)}</webwriter-pages>`);
    widget.parentElement!.style.width = "720px";
    await frame(2);
    let field = items<HTMLInputElement>(widget, ".page-label-input")[0];
    assert.equal(items(widget, ".page-label-input").length, 1, "only the selected tab is editable");
    assert.equal(field.placeholder, "Page 1");
    assert.equal(field.value, "");
    assert.isFalse(widget.children[0].hasAttribute("label"), "placeholder is not saved as a label");
    assert.equal(items(widget, ".page-tab .page-number").length, 0, "no tab numbers");
    const short = field.getBoundingClientRect().width;
    const recorder = steps(widget);
    field.focus();
    assert.equal(getComputedStyle(field).outlineStyle, "none", "caret is the editing indicator");
    field.value = "An introduction to the topic";
    field.dispatchEvent(new InputEvent("input", { bubbles: true, composed: true }));
    await widget.updateComplete;
    await frame(2);
    assert.equal(widget.children[0].getAttribute("label"), "An introduction to the topic");
    assert.deepEqual(recorder.stop(), ["start", "end"], "label edit is one undo step");
    assert.isAbove(field.getBoundingClientRect().width, short, "field grows with its label");
    widget.children[0].setAttribute("label", "Remote label");
    await until(() => field.value === "Remote label", "external attribute updates focused input");
    field.setSelectionRange(3, 3);
    field.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, composed: true }));
    assert.equal(widget.activePageIndex, 0, "arrow keys are reserved for text editing");
    items<HTMLButtonElement>(widget, ".page-tab .page-select")[0].click();
    await widget.updateComplete;
    assert.equal(widget.activePageIndex, 1, "first click selects the inactive tab");
    field = items<HTMLInputElement>(widget, ".page-label-input")[0];
    assert.notEqual(widget.shadowRoot!.activeElement, field, "selection does not begin text editing");
    assert.equal(field.placeholder, "Page 2");
    field.focus();
    assert.equal(widget.shadowRoot!.activeElement, field, "selected label accepts editing");
    widget.children[0].setAttribute("label", "<b>Plain text</b>");
    await until(() => items<HTMLButtonElement>(widget, ".page-tab .page-select")[0].textContent!.includes("<b>Plain text</b>"), "inactive label follows external updates");
    assert.isNull(widget.shadowRoot!.querySelector(".page-tab b"));
    items<HTMLButtonElement>(widget, ".page-tab .page-select")[0].click();
    await widget.updateComplete;
    field = items<HTMLInputElement>(widget, ".page-label-input")[0];
    field.value = "";
    field.dispatchEvent(new InputEvent("input", { bubbles: true, composed: true }));
    await widget.updateComplete;
    assert.isFalse(widget.children[0].hasAttribute("label"), "clearing restores the placeholder");
  });

  it("aligns tab action icons with the page labels at every width", async function () {
    const widget = await mount(`<webwriter-pages contenteditable="">${pages(4)}</webwriter-pages>`);
    for (const width of [300, 520, 720, 1400]) {
      widget.parentElement!.style.width = `${width}px`;
      await frame(2);
      const label = items(widget, ".page-label-input")[0].getBoundingClientRect();
      const center = label.top + label.height / 2;
      for (const button of items(widget, ".page-tabs-row > .add-page, .controls-rows sl-icon-button, .page-tab.active .remove-btn")) {
        const box = button.getBoundingClientRect();
        assert.closeTo(box.top + box.height / 2, center, 1.1, `action aligns with label at ${width}px`);
      }
    }
  });

  it("scrolls the active preview far enough to expose its overlapping remove button", async function () {
    this.timeout(10000);
    const widget = await mount(`<webwriter-pages type="pages" contenteditable="">${pages(12)}</webwriter-pages>`);
    widget.parentElement!.style.width = "720px";
    for (const direction of ["ltr", "rtl"]) {
      widget.dir = direction;
      await frame(2);
      for (const index of [5, 0, 11]) {
        items<HTMLButtonElement>(widget, ".page-thumb-select")[index].click();
        await widget.updateComplete;
        await until(() => {
          const strip = items(widget, ".page-thumbs")[0];
          const viewport = strip.getBoundingClientRect();
          const remove = items(widget, ".page-thumb.active .remove-btn")[0].getBoundingClientRect();
          return remove.left >= viewport.left && remove.right <= viewport.left + strip.clientWidth;
        }, `remove button is fully visible for ${direction} page ${index + 1}`);
      }
    }
  });

  it("keeps a gap between the add card and scrolling previews and appends a page", async function () {
    const widget = await mount(`<webwriter-pages type="pages" contenteditable="">${pages(12)}</webwriter-pages>`);
    const strip = items(widget, ".page-thumbs")[0];
    const add = items<HTMLButtonElement>(widget, ".add-page")[0];
    assert.equal(strip.nextElementSibling, add.parentElement, "add card and fullscreen are outside the scroller");
    assert.isNull(widget.shadowRoot!.querySelector(".add-btn"), "no toolbar add button");
    for (const width of [300, 720, 1100]) {
      widget.parentElement!.style.width = `${width}px`;
      await frame(2);
      const initial = add.getBoundingClientRect();
      for (const progress of [0, 0.5, 1]) {
        strip.scrollLeft = (strip.scrollWidth - strip.clientWidth) * progress;
        strip.scrollTop = (strip.scrollHeight - strip.clientHeight) * progress;
        await frame();
        const viewport = strip.getBoundingClientRect();
        const card = add.getBoundingClientRect();
        const pane = items(widget, '[part="actions"]')[0].getBoundingClientRect();
        const gap = width >= 1100 ? card.top - viewport.bottom : card.left - viewport.right;
        assert.closeTo(gap, 8, 1, `gap at ${width}/${progress}`);
        assert.closeTo(card.left, initial.left, 1, "add card does not move when scrolling");
        assert.closeTo(card.top, initial.top, 1, "add card stays visible when scrolling");
        assert.isAtMost(card.right, pane.right, "add card fits the pane");
        assert.closeTo(viewport.left, pane.left, 1, "scroller reaches the left edge");
        if (width >= 520 && width < 1100) assert.closeTo(viewport.bottom, pane.bottom, 1, "horizontal scroller reaches the bottom edge");
        assert.equal(getComputedStyle(strip).scrollbarWidth, "thin");
        assert.closeTo(card.width / card.height, 16 / 9, 0.01, "add card is page-shaped");
      }
    }
    add.click();
    await widget.updateComplete;
    assert.equal(widget.querySelectorAll("webwriter-page").length, 13);
    assert.equal(widget.activePageIndex, 12, "new page is appended and selected");
    assert.isNull(widget.querySelector("button"), "controls stay out of authored content");
  });

  it("fills the page area and ends at the controls under the editor's block display rule", async function () {
    const widget = await mount(`<webwriter-pages type="pages" contenteditable=""><webwriter-page><p></p></webwriter-page></webwriter-pages>`);
    const style = document.createElement("style");
    style.textContent = "webwriter-pages:not([hidden]) { display: block; }";
    widget.parentElement!.append(style);
    for (const type of ["pages", "tabs"] as const) {
      widget.type = type;
      await widget.updateComplete;
      for (const width of [300, 720, 1100]) {
        widget.parentElement!.style.width = `${width}px`;
        await frame(2);
        const area = widget.shadowRoot!.querySelector("slot:not([name])")!.getBoundingClientRect();
        const page = widget.querySelector("webwriter-page")!.getBoundingClientRect();
        const host = widget.getBoundingClientRect();
        assert.closeTo(page.height, area.height, 1, `${type} page fills its slot at ${width}`);
        assert.closeTo(page.width / page.height, 16 / 9, 0.01, `${type} page ratio at ${width}`);
        if (type === "pages") {
          const pane = widget.shadowRoot!.querySelector('[part="actions"]')!.getBoundingClientRect();
          if (width >= 1100) {
            assert.closeTo(pane.left, page.right, 1, `pane beside page at ${width}`);
            assert.closeTo(pane.height, page.height, 1, `pane matches page height at ${width}`);
          } else {
            assert.closeTo(pane.top, page.bottom, 1, `pane touches page at ${width}`);
          }
          assert.closeTo(pane.bottom, host.bottom, 1, `no blank area below pane at ${width}`);
        } else {
          assert.closeTo(page.bottom, host.bottom, 1, `no blank area below page at ${width}`);
        }
      }
    }
  });

  it("reorders the authored pages in the vertical preview pane", async function () {
    const widget = await mount(`<webwriter-pages type="pages" contenteditable="">${pages(4)}</webwriter-pages>`);
    widget.parentElement!.style.width = "1100px";
    await frame(2);
    const thumbs = items(widget, ".page-thumb");
    await drag(thumbs[0], thumbs[2]);
    await until(() => order(widget).join() === "s2,s3,s1,s4", `order ${order(widget)}`);
    assert.equal(widget.activePageIndex, 2);
  });

  describe("drag", function () {
    it("reorders the authored pages from the thumbnails in one transaction", async function () {
      const widget = await mount(`<webwriter-pages type="pages" contenteditable="">${pages(4)}</webwriter-pages>`);
      const recorder = steps(widget);
      const thumbs = items(widget, ".page-thumb");
      const { lifted } = await drag(thumbs[0], thumbs[2]);
      await until(() => order(widget).join() === "s2,s3,s1,s4", `order ${order(widget)}`);
      assert.isTrue(lifted, "item was lifted");
      assert.equal(widget.activePageIndex, 2, "active index follows the moved page");
      await until(() => (widget.children[2] as any).active === true, "active attribute");
      assert.deepEqual(recorder.stop(), ["start", "dragcommit", "end"], "one transaction");
      assert.isNull(widget.shadowRoot!.querySelector("[data-ww-dragging]"), "no drag state left");
      assert.deepEqual([...widget.querySelectorAll("webwriter-page")].map(page => page.getAttributeNames().filter(name => name.startsWith("data-ww")).length), [0, 0, 0, 0], "nothing written to pages");
    });

    it("moves a page backwards and to the end", async function () {
      const widget = await mount(`<webwriter-pages type="pages" contenteditable="">${pages(4)}</webwriter-pages>`);
      const thumbs = items(widget, ".page-thumb");
      await drag(thumbs[3], thumbs[0]);
      await until(() => order(widget)[0] === "s4" || order(widget)[1] === "s4", `order ${order(widget)}`);
      assert.deepEqual([...order(widget)].sort(), ["s1", "s2", "s3", "s4"]);
      assert.equal(widget.activePageIndex, order(widget).indexOf("s4"));
      const before = order(widget);
      const last = items(widget, ".page-thumb").at(-1)!;
      await drag(items(widget, ".page-thumb")[0], last);
      await until(() => order(widget).at(-1) === before[0], `order ${order(widget)}`);
    });

    it("cancels with Escape without a change or a transaction", async function () {
      const widget = await mount(`<webwriter-pages type="pages" contenteditable="">${pages(3)}</webwriter-pages>`);
      const recorder = steps(widget);
      const thumbs = items(widget, ".page-thumb");
      const { lifted } = await drag(thumbs[0], thumbs[2], { cancel: true });
      assert.isTrue(lifted, "lifted");
      assert.deepEqual(order(widget), ["s1", "s2", "s3"]);
      assert.deepEqual(recorder.stop(), []);
      await until(() => !widget.shadowRoot!.querySelector("[data-ww-dragging]"), "drag state cleared");
    });

    it("reorders in the tabs view too", async function () {
      const widget = await mount(`<webwriter-pages contenteditable="" type="tabs">${pages(3)}</webwriter-pages>`);
      const tabs = items(widget, ".page-tab");
      assert.equal(tabs.length, 3);
      await drag(tabs[2], tabs[0]);
      await until(() => order(widget).join() !== "s1,s2,s3", `order ${order(widget)}`);
      assert.isTrue(order(widget).indexOf("s3") < 2);
      assert.equal(widget.activePageIndex, order(widget).indexOf("s3"));
    });

    it("navigates when thumbnails are clicked and never picks a page up", async function () {
      const widget = await mount(`<webwriter-pages type="pages" contenteditable="">${pages(3)}</webwriter-pages>`);
      const thumbs = () => items(widget, ".page-thumb");
      thumbs()[0].click();
      thumbs()[2].click();
      await until(() => widget.activePageIndex === 2, "navigated");
      await frame(3);
      assert.deepEqual(order(widget), ["s1", "s2", "s3"]);
      assert.isNull(widget.shadowRoot!.querySelector("[data-ww-dragging]"), "nothing held");
    });
  });

  it("makes add, duplicate and remove one undo step each", async function () {
    const widget = await mount(`<webwriter-pages type="pages" contenteditable="">${pages(2)}</webwriter-pages>`);
    const run = async (action: () => void) => {
      const recorder = steps(widget);
      action();
      await widget.updateComplete;
      await frame(2);
      return recorder.stop();
    };
    const click = (selector: string) => () => widget.shadowRoot!.querySelector<HTMLElement>(selector)!.click();
    assert.deepEqual(await run(click(".add-page")), ["start", "end"], "add");
    assert.equal(widget.querySelectorAll("webwriter-page").length, 3);
    assert.deepEqual(await run(() => widget.duplicatePage(widget.activePageIndex)), ["start", "end"], "duplicate");
    assert.equal(widget.querySelectorAll("webwriter-page").length, 4);
    assert.deepEqual(await run(click(".remove-btn")), ["start", "end"], "remove");
    assert.equal(widget.querySelectorAll("webwriter-page").length, 3);
    assert.deepEqual(await run(() => widget.duplicateActivePage()), ["start", "end"], "action");
  });
});

mocha.run();

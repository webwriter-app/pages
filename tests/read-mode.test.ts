/// <reference types="mocha" />
import "mocha/mocha.js";
import { assert } from "chai";
import { getMochaConfig } from "@webwriter/build/test";
import "../src/widgets/webwriter-page";
import "../src/widgets/webwriter-pages";
import "../src/widgets/webwriter-slides";
import { drag, frame, items, mount, order, pages, unmountAll, until, visible } from "./helpers";

mocha.setup(getMochaConfig());

describe("<webwriter-pages> in read mode", function () {
  beforeEach(function () {
    document.designMode = "off";
  });
  afterEach(function () {
    unmountAll();
    document.designMode = "off";
  });

  it("reveals authored fragments on inactive slides when opening and navigating a deck", async function () {
    const original = location.href;
    try {
      history.replaceState(null, "", "#old-slide");
      const widget = await mount(`<webwriter-slides><webwriter-page id="first"><p id="slide-note">First</p></webwriter-page>
        <webwriter-page id="old-slide"><p>Second</p></webwriter-page></webwriter-slides>`);
      await frame(3);
      assert.equal(widget.activePage?.id, "old-slide");
      history.replaceState(null, "", "#slide-note");
      dispatchEvent(new HashChangeEvent("hashchange"));
      await frame(3);
      assert.equal(widget.activePage?.id, "first");
    } finally {
      history.replaceState(null, "", original);
    }
  });

  it("adds a keyboard scroll target only to an overflowing page in read mode", async function () {
    const widget = await mount(`<webwriter-pages style="width: 450px"><webwriter-page label="Create"><p>Text</p></webwriter-page></webwriter-pages>`);
    const page = widget.activePage!;
    const text = page.querySelector("p")!;
    const target = () => page.shadowRoot!.querySelector<HTMLElement>('[tabindex="0"]');
    await frame(3);
    assert.isNull(target(), "short pages do not add a tab stop");
    text.style.height = "1200px";
    const reader = await until(target, "a keyboard target after the text grows");
    assert.equal(reader.getAttribute("aria-label"), "Create");
    reader.focus();
    assert.equal(page.shadowRoot!.activeElement, reader);
    assert.notInclude(page.outerHTML, "tabindex", "the focus target stays out of the authored page");
    widget.type = "pages";
    await until(() => !target(), "clipped slides do not scroll");
    widget.type = "tabs";
    await until(target, "scrolling after switching back to tabs");
    widget.setAttribute("contenteditable", "");
    await until(() => !target(), "editing keeps the native caret");
    widget.removeAttribute("contenteditable");
    await until(target, "scrolling after leaving edit mode");
    text.style.height = "";
    await until(() => !target(), "the extra tab stop disappears when the content fits");
  });

  describe("reading completion", function () {
    // Checks & Tests places this frame offscreen. Observe visibility relative to its own viewport.
    const NativeObserver = window.IntersectionObserver;
    before(() => {
      if (window === window.top) return;
      window.IntersectionObserver = class extends NativeObserver {
        constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
          super(callback, { root: document, ...options });
        }
      };
    });
    after(() => { window.IntersectionObserver = NativeObserver; });

    const overview = (widget: Element) => items(widget, ".completion-overview")[0];
    const completed = (widget: Element) => items(widget, ".page-completion").length;
    const open = async (widget: Element, index: number) => {
      items<HTMLButtonElement>(widget, "button.page-select")[index].click();
      await frame(3);
    };

    it("is off by default and restores only the setting, not reader progress, from HTML", async function () {
      const widget = await mount(`<webwriter-pages>${pages(2)}</webwriter-pages>`);
      await frame(3);
      assert.isFalse(widget.completionIndicators);
      assert.isFalse(widget.hasAttribute("completion-indicators"));
      assert.isUndefined(overview(widget));
      widget.completionIndicators = true;
      await frame(4);
      assert.equal(completed(widget), 0, "opening a page is not completion");
      await open(widget, 1);
      await until(() => completed(widget) === 1, "first page completes on leaving");
      await open(widget, 0);
      await until(() => overview(widget).classList.contains("complete"), "all pages complete");
      const saved = await mount(widget.outerHTML);
      await frame(4);
      assert.equal(completed(saved), 0, "reopening starts fresh, including the active page");
      assert.isTrue(saved.completionIndicators);
      assert.isFalse(overview(saved).classList.contains("complete"), "second page is unread for the new reader");
      assert.isTrue([...widget.children].every(page => !page.hasAttribute("completed")), "progress stays out of authored pages");
    });

    for (const type of ["tabs", "pages"]) {
      it(`shows page bubbles and an aggregate check in the ${type} controls`, async function () {
        const widget = await mount(`<webwriter-pages type="${type}" completion-indicators>${pages(3)}</webwriter-pages>`);
        await frame(4);
        await open(widget, 0);
        assert.equal(completed(widget), 0, "selecting the same page is not leaving it");
        assert.equal(overview(widget).getAttribute("aria-label"), "Pages completed: 0 / 3");
        assert.isFalse(overview(widget).classList.contains("complete"));
        for (const index of [1, 2]) await open(widget, index);
        assert.equal(completed(widget), 2, "last page remains pending while active");
        await open(widget, 0);
        await until(() => completed(widget) === 3, "every read page has been left");
        assert.isTrue(overview(widget).classList.contains("complete"));
        assert.equal(overview(widget).title, "Pages completed: 3 / 3");
        const pane = overview(widget).closest("aside")!;
        assert.equal(pane.getAttribute("part"), type === "tabs" ? "tabs" : "actions");
        const bubble = items(widget, ".page-completion")[0];
        assert.equal(bubble.getAttribute("aria-label"), "Page completed");
        assert.isNotNull(bubble.querySelector("sl-icon[aria-hidden=true]"));
      });
    }

    it("requires the bottom of a scrollable page and retains completion after scrolling back up", async function () {
      const widget = await mount('<webwriter-pages completion-indicators><webwriter-page><p style="height:1800px">Long page</p></webwriter-page><webwriter-page><p>Short page</p></webwriter-page></webwriter-pages>');
      const page = widget.children[0] as HTMLElement;
      await frame(4);
      assert.isAbove(page.scrollHeight, page.clientHeight + 10);
      assert.equal(completed(widget), 0);
      page.scrollTop = (page.scrollHeight - page.clientHeight) / 2;
      await frame(3);
      assert.equal(completed(widget), 0, "halfway is not finished");
      await open(widget, 1);
      assert.equal(completed(widget), 0, "unread long page and active short page are incomplete");
      page.scrollTop = page.scrollHeight;
      page.dispatchEvent(new Event("scroll"));
      await frame(3);
      assert.equal(completed(widget), 0, "a hidden page cannot complete");
      await open(widget, 0);
      await until(() => completed(widget) === 1, "short page completes after leaving");
      page.scrollTop = page.scrollHeight;
      await frame(3);
      assert.equal(completed(widget), 1, "bottom reached but page is still active");
      page.scrollTop = 0;
      widget.type = "pages";
      await frame(3);
      assert.equal(completed(widget), 1, "changing layout is not leaving the page");
      await open(widget, 1);
      assert.equal(completed(widget), 2, "completion survives returning to the top and switching layouts");
    });

    it("counts a page when scrolling to the bottom and switching before the next animation frame", async function () {
      const widget = await mount('<webwriter-pages completion-indicators><webwriter-page><p style="height:1800px">Long page</p></webwriter-page><webwriter-page><p>Next</p></webwriter-page></webwriter-pages>');
      await frame(4);
      const page = widget.children[0] as HTMLElement;
      page.scrollTop = page.scrollHeight;
      items<HTMLButtonElement>(widget, "button.page-select")[1].click();
      await until(() => completed(widget) === 1, "departure samples the final scroll position");
      assert.equal(overview(widget).title, "Pages completed: 1 / 2");
    });

    it("rechecks overflow after direct content changes and container resizing", async function () {
      const widget = await mount('<webwriter-pages completion-indicators><webwriter-page><p style="height:1800px">Long</p></webwriter-page><webwriter-page><p style="height:400px">Resize</p></webwriter-page></webwriter-pages>');
      widget.parentElement!.style.width = "320px";
      const page = widget.children[0] as HTMLElement;
      await frame(4);
      assert.equal(completed(widget), 0);
      page.querySelector("p")!.style.height = "1px";
      await frame(3);
      assert.equal(completed(widget), 0, "updated content fits but is still active");
      await open(widget, 1);
      assert.equal(completed(widget), 1, "new page overflows");
      widget.parentElement!.style.width = "900px";
      await frame(3);
      assert.equal(completed(widget), 1, "resizing alone does not complete it");
      await open(widget, 0);
      await until(() => completed(widget) === 2, "resized page completes after leaving");
    });

    it("counts current page identities through reordering, removal and duplication", async function () {
      const widget = await mount(`<webwriter-pages completion-indicators>${pages(3)}</webwriter-pages>`);
      await frame(4);
      await open(widget, 1);
      await until(() => completed(widget) === 1, "first page complete after leaving");
      const first = widget.children[0];
      widget.append(first);
      await until(() => overview(widget).getAttribute("aria-label") === "Pages completed: 2 / 3", "previous page and moved completed page");
      assert.isNotNull(items(widget, ".page-tab")[2].querySelector(".page-completion"), "mark follows moved page");
      first.remove();
      await until(() => overview(widget).getAttribute("aria-label") === "Pages completed: 1 / 2", "removed page excluded");
      const clone = widget.children[0].cloneNode(true);
      widget.append(clone);
      await until(() => items(widget, ".page-tab").length === 3, "clone added");
      assert.isNull(items(widget, ".page-tab")[2].querySelector(".page-completion"), "clone does not inherit progress");
    });

    it("pauses while disabled or editing, and resumes after reconnection", async function () {
      const widget = await mount(`<webwriter-pages contenteditable="true" completion-indicators>${pages(2)}</webwriter-pages>`);
      await frame(4);
      assert.equal(completed(widget), 0, "authoring is not reading");
      widget.removeAttribute("contenteditable");
      await until(() => items(widget, ".page-label-input").length === 0, "switch to read mode");
      await frame(3);
      assert.equal(completed(widget), 0, "mode switch is not completion");
      widget.completionIndicators = false;
      await widget.updateComplete;
      await open(widget, 1);
      assert.isUndefined(overview(widget));
      const parent = widget.parentElement!;
      widget.remove();
      widget.completionIndicators = true;
      await frame(3);
      assert.isNull(widget.parentElement);
      parent.append(widget);
      await frame(4);
      assert.equal(completed(widget), 0, "disconnecting or reconnecting is not completion");
      await open(widget, 0);
      await until(() => completed(widget) === 1, "tracking resumes and counts after leaving");
    });

    it("does not count a page before the widget is visible", async function () {
      const widget = await mount(`<webwriter-pages style="display:none" completion-indicators>${pages(2)}</webwriter-pages>`);
      await frame(4);
      assert.equal(completed(widget), 0);
      await open(widget, 1);
      assert.equal(completed(widget), 0, "leaving a hidden page does not count");
      widget.style.display = "block";
      await frame(4);
      assert.equal(completed(widget), 0, "visible active page is still pending");
      await open(widget, 0);
      await until(() => completed(widget) === 1, "visible page completes after leaving");
      assert.isFalse(overview(widget).classList.contains("complete"), "unopened page stays unread");
    });
  });

  it("does not move the document selection when a page is removed outside editing", async function () {
    const widget = await mount(`<webwriter-pages>${pages(2)}</webwriter-pages>`);
    const paragraph = document.createElement("p");
    paragraph.textContent = "Reading outside the widget";
    widget.parentElement!.prepend(paragraph);
    const selection = document.getSelection()!;
    selection.setPosition(paragraph.firstChild, 3);
    widget.removeActivePage();
    await widget.updateComplete;
    await frame(2);
    assert.equal(widget.children.length, 1);
    assert.equal(selection.anchorNode, paragraph.firstChild);
    assert.equal(selection.anchorOffset, 3);
  });

  it("shows readers no authoring controls and nothing can be dragged", async function () {
    const widget = await mount(`<webwriter-pages type="pages">${pages(3)}</webwriter-pages>`);
    assert.equal(items(widget, "sl-icon-button[data-ww-can]").filter(visible).length, 0, "visible author controls");
    assert.equal(items(widget, ".add-page").length, 0, "no author add card");
    assert.equal(items(widget, "[data-ww-drag]").length, 0, "drag markers");
    const before = order(widget);
    const [first, , last] = items(widget, ".page-thumb");
    await drag(first, last);
    assert.deepEqual(order(widget), before);
  });

  it("fits single media to the page without padding or distorted proportions", async function () {
    const image = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="640"><rect width="320" height="640" fill="teal"/></svg>')}`;
    const widget = await mount(`<webwriter-pages><webwriter-page><!--keep--><picture style="width:320px"><img src="${image}" width="320" height="640" alt="Portrait"></picture></webwriter-page></webwriter-pages>`);
    widget.parentElement!.style.width = "720px";
    const page = widget.querySelector<HTMLElement>("webwriter-page")!;
    const img = page.querySelector("img")!;
    await img.decode();
    for(const type of ["tabs", "pages"] as const) {
      widget.type = type;
      await widget.updateComplete;
      await frame(2);
      const style = getComputedStyle(page), rect = page.getBoundingClientRect();
      const media = img.getBoundingClientRect();
      assert.equal(style.padding, "0px");
      assert.closeTo(media.width, rect.width - page.clientLeft * 2, 1);
      assert.closeTo(media.height, rect.height - page.clientTop * 2, 1);
      assert.equal(getComputedStyle(img).objectFit, "contain", "media remains uncropped and proportional");
      assert.equal(img.naturalWidth / img.naturalHeight, 0.5, "portrait source is preserved");
      assert.isAtMost(page.scrollHeight, page.clientHeight + 1, "no media scrollbar");
    }
    page.insertAdjacentHTML("beforeend", "<p>Caption</p>");
    await frame(2);
    assert.isAbove(parseFloat(getComputedStyle(page).paddingTop), 0, "mixed content keeps its padding");
    assert.equal(img.getAttribute("width"), "320", "authored dimensions are preserved");
    page.querySelector("p")!.remove();
    await frame(2);
    assert.equal(getComputedStyle(page).padding, "0px", "direct DOM changes update layout");
    page.replaceChildren(document.createElement("video"));
    await frame(2);
    const video = page.firstElementChild as HTMLVideoElement;
    assert.equal(getComputedStyle(video).objectFit, "contain");
    assert.closeTo(video.getBoundingClientRect().height, page.clientHeight, 1);
    assert.equal(getComputedStyle(page).padding, "0px");
  });

  it("matches active tabs and their connecting edge to each page background", async function () {
    const widget = await mount('<webwriter-pages><webwriter-page style="background-color:rgb(220, 235, 255)"><p>First</p></webwriter-page><webwriter-page style="background-color:rgb(240, 225, 255)"><p>Second</p></webwriter-page></webwriter-pages>');
    const page = widget.children[0] as HTMLElement;
    const active = () => items(widget, ".page-tab.active")[0];
    const matchesPage = (element: Element) => getComputedStyle(active()).backgroundColor === getComputedStyle(element).backgroundColor
      && getComputedStyle(active(), "::after").backgroundColor === getComputedStyle(element).backgroundColor;
    assert.isTrue(matchesPage(page));
    assert.equal(getComputedStyle(items(widget, ".page-tab:not(.active)")[0]).backgroundColor, "rgba(0, 0, 0, 0)", "inactive tab stays transparent");
    page.style.backgroundColor = "rgb(250, 230, 210)";
    await until(() => matchesPage(page), "direct style updates reach the tab");
    const style = document.createElement("style");
    style.textContent = "webwriter-page.page-background-test {background-color:rgb(210, 240, 225)}";
    widget.parentElement!.append(style);
    page.style.removeProperty("background-color");
    page.classList.add("page-background-test");
    await until(() => matchesPage(page), "preset class changes reach the tab");
    items<HTMLButtonElement>(widget, ".page-tab .page-select")[1].click();
    await widget.updateComplete;
    assert.isTrue(matchesPage(widget.children[1]), "new active page supplies its background");
    (widget.children[1] as HTMLElement).style.removeProperty("background-color");
    await until(() => getComputedStyle(active()).backgroundColor === "rgb(255, 255, 255)", "transparent pages retain the normal white tab");
  });

  it("preserves plaintext tab labels through serialization and follows external updates", async function () {
    const widget = await mount(`<webwriter-pages><webwriter-page label="Introduction"><p>First</p></webwriter-page><webwriter-page><p>Second</p></webwriter-page></webwriter-pages>`);
    const saved = await mount(widget.outerHTML);
    assert.equal(items(saved, ".page-label-input").length, 0, "readers cannot edit labels");
    const buttons = items<HTMLButtonElement>(saved, ".page-tab .page-select");
    assert.equal(buttons[0].textContent!.trim(), "Introduction");
    assert.equal(buttons[1].textContent!.trim(), "Page 2");
    saved.children[0].setAttribute("label", "Updated remotely");
    await until(() => buttons[0].textContent!.trim() === "Updated remotely", "reader sees external label change");
    buttons[1].click();
    await saved.updateComplete;
    assert.equal(saved.activePageIndex, 1);
    assert.isFalse(saved.children[1].hasAttribute("label"), "placeholder remains transient");
  });

  it("navigates with the arrow keys, to the end with Shift and by ten with Ctrl", async function () {
    const widget = await mount(`<webwriter-pages type="pages">${pages(4)}</webwriter-pages>`);
    const key = (name: string, init: KeyboardEventInit = {}) => window.dispatchEvent(new KeyboardEvent("keydown", { key: name, bubbles: true, ...init }));
    key("ArrowRight");
    assert.equal(widget.activePageIndex, 1);
    key("ArrowRight", { shiftKey: true });
    assert.equal(widget.activePageIndex, 3);
    key("ArrowLeft");
    assert.equal(widget.activePageIndex, 2);
    key("ArrowLeft", { ctrlKey: true });
    assert.equal(widget.activePageIndex, 0);
  });

  it("leaves the arrow keys to text entry and to Alt combinations", async function () {
    const widget = await mount(`<webwriter-pages type="pages">${pages(3)}<input id="field"></webwriter-pages>`);
    const field = widget.querySelector<HTMLInputElement>("#field")!;
    field.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, composed: true }));
    assert.equal(widget.activePageIndex, 0, "typing in an input");
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight", altKey: true }));
    assert.equal(widget.activePageIndex, 0, "Alt+Arrow is the browser's");
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" }));
    assert.equal(widget.activePageIndex, 1);
  });

  it("selects a page with the keyboard through the labelled buttons", async function () {
    const widget = await mount(`<webwriter-pages type="pages">${pages(3)}</webwriter-pages>`);
    const buttons = items<HTMLButtonElement>(widget, "button.page-select");
    assert.equal(buttons.length, 3);
    assert.isTrue(buttons.every(button => button.getAttribute("aria-label")!.length > 0), "labels");
    assert.isTrue(items(widget, "sl-icon-button").every(button => (button as any).label), "icon button labels");
    buttons[2].focus();
    assert.equal(widget.shadowRoot!.activeElement, buttons[2]);
    buttons[2].click();
    await until(() => widget.activePageIndex === 2, "selected");
    await widget.updateComplete;
    assert.equal(items(widget, "button.page-select")[2].getAttribute("aria-current"), "true");
    assert.isNull(items(widget, "button.page-select")[0].getAttribute("aria-current"));
  });

  it("keeps the fullscreen button usable with a small theme at 300px", async function () {
    const widget = await mount(`<webwriter-pages style="width: 300px; --sl-font-size-small: 8.75px; --sl-spacing-x-small: 5px">${pages(4)}</webwriter-pages>`);
    const button = await until(() => widget.shadowRoot!.querySelector("#fullscreen")?.shadowRoot?.querySelector("button"), "fullscreen button");
    const box = button.getBoundingClientRect();
    assert.isAtLeast(Math.min(box.width, box.height), 24);
    assert.isAtMost(widget.scrollWidth, widget.clientWidth);
  });

  it("works with a touch tap on a thumbnail and has touch-sized controls", async function () {
    const widget = await mount(`<webwriter-pages type="pages">${pages(3)}</webwriter-pages>`);
    const thumb = items(widget, ".page-thumb")[1];
    const rect = thumb.getBoundingClientRect();
    const init = { bubbles: true, composed: true, pointerType: "touch", pointerId: 3, isPrimary: true, clientX: rect.left + 20, clientY: rect.top + 20 };
    thumb.dispatchEvent(new PointerEvent("pointerdown", init));
    thumb.dispatchEvent(new PointerEvent("pointerup", init));
    thumb.click();
    await until(() => widget.activePageIndex === 1, "tapped");
    for (const button of items(widget, "sl-icon-button")) {
      const box = button.getBoundingClientRect();
      if (!box.width) continue;
      assert.isAtLeast(Math.min(box.width, box.height), 24, "target size");
    }
  });

  it("takes text color, font and accent from the page theme", async function () {
    const wrap = document.createElement("div");
    wrap.style.cssText = "--ww-text-color: rgb(1, 2, 3); --ww-font-family: Courier, monospace; --ww-theme-accent-1: rgb(200, 10, 20)";
    wrap.innerHTML = `<webwriter-pages type="pages">${pages(2)}</webwriter-pages>`;
    document.body.append(wrap);
    const widget = wrap.firstElementChild as any;
    await widget.updateComplete;
    await until(() => widget.shadowRoot.querySelector(".page-thumb"), "thumbs");
    try {
      assert.equal(getComputedStyle(widget).color, "rgb(1, 2, 3)");
      assert.include(getComputedStyle(widget).fontFamily, "Courier");
      assert.equal(getComputedStyle(widget.shadowRoot.querySelector(".page-thumb.active")).borderTopColor, "rgb(200, 10, 20)");
      assert.equal(getComputedStyle(widget.shadowRoot.querySelector(".page-thumbs")).color, "rgb(1, 2, 3)");
    } finally {
      wrap.remove();
    }
  });

  it("keeps pages at 16:9 across widths even when their content overflows", async function () {
    const widget = await mount(`<webwriter-pages type="pages">${pages(2)}</webwriter-pages>`);
    widget.querySelector("webwriter-page")!.innerHTML = "<p>Long page content</p>".repeat(50);
    assert.equal(getComputedStyle(widget.activePage).overflow, "clip", "slides never scroll");
    const box = widget.parentElement!;
    for (const width of [300, 720, 1099, 1100, 2400]) {
      box.style.width = `${width}px`;
      await frame(2);
      const rect = widget.getBoundingClientRect();
      assert.isAtMost(rect.width, 2100, `max at ${width}`);
      const page = widget.activePage.getBoundingClientRect();
      assert.closeTo(page.width / page.height, 16 / 9, 0.01, `page ratio at ${width}`);
      assert.isAtMost(widget.scrollWidth, rect.width + 1, `no sideways overflow at ${width}`);
    }
  });

  it("applies saved and external orientation changes to both layouts and their preview cards", async function () {
    const widget = await mount(`<webwriter-pages orientation="portrait">${pages(2)}</webwriter-pages>`);
    assert.equal(widget.orientation, "portrait");
    for(const type of ["tabs", "pages"] as const) {
      widget.type = type;
      for(const orientation of ["portrait", "landscape"] as const) {
        widget.setAttribute("orientation", orientation);
        await widget.updateComplete;
        for(const width of [300, 720, 1100]) {
          widget.parentElement!.style.width = `${width}px`;
          await frame(2);
          const page = widget.activePage.getBoundingClientRect();
          const ratio = orientation === "portrait" ? 9 / 16 : 16 / 9;
          assert.closeTo(page.width / page.height, ratio, 0.01, `${type}/${orientation}/${width}`);
          for(const card of items(widget, ".page-thumb")) {
            const box = card.getBoundingClientRect();
            assert.closeTo(box.width / box.height, ratio, 0.01, "preview matches page orientation");
          }
          assert.isAtMost(widget.scrollWidth, widget.getBoundingClientRect().width + 1, "no sideways overflow");
        }
      }
    }
    widget.orientation = "portrait";
    await widget.updateComplete;
    assert.equal(widget.getAttribute("orientation"), "portrait");
    const restored = await mount(widget.outerHTML);
    assert.equal(restored.orientation, "portrait", "orientation survives saving and reopening");
    widget.removeAttribute("orientation");
    await widget.updateComplete;
    assert.equal(widget.orientation, "landscape", "removing the attribute restores the default");
  });

  it("sizes the page from available width and overrides saved child dimensions", async function () {
    const widget = await mount(`<webwriter-pages><webwriter-page style="width:80px;height:800px"><p>Saved content</p></webwriter-page></webwriter-pages>`);
    const page = widget.querySelector<HTMLElement>("webwriter-page")!;
    for(const type of ["tabs", "pages"] as const) {
      widget.type = type;
      for(const orientation of ["landscape", "portrait"] as const) {
        widget.orientation = orientation;
        await widget.updateComplete;
        for(const width of [300, 720, 1100]) {
          widget.parentElement!.style.width = `${width}px`;
          await frame(2);
          const host = widget.getBoundingClientRect();
          const pane = items(widget, '[part="actions"]')[0]?.getBoundingClientRect();
          const available = type === "pages" && width >= 1100 ? host.width - pane!.width : host.width;
          const rect = page.getBoundingClientRect();
          assert.closeTo(rect.width, available, 1, "page fills its available column");
          assert.closeTo(rect.height, available / (orientation === "portrait" ? 9 / 16 : 16 / 9), 1, "height follows width and orientation");
        }
      }
    }
    assert.equal(page.style.width, "80px", "saved markup is preserved");
    assert.equal(page.style.height, "800px", "saved markup is preserved");
  });

  it("fills a resized widget under the editor's prose-width sizing rule", async function () {
    const widget = await mount(`<webwriter-pages>${pages(2)}</webwriter-pages>`);
    const theme = document.createElement("style");
    theme.textContent = `body :is(webwriter-pages, webwriter-page) {
      max-inline-size: min(100%, var(--ww-widget-max, var(--ww-prose-max, 45rem)));
    }`;
    widget.parentElement!.prepend(theme);
    widget.style.maxInlineSize = "none";
    for(const type of ["tabs", "pages"] as const) {
      widget.type = type;
      for(const orientation of ["landscape", "portrait"] as const) {
        widget.orientation = orientation;
        await widget.updateComplete;
        for(const width of [900, 1280]) {
          widget.parentElement!.style.width = `${width}px`;
          await frame(2);
          const context = `${type}/${orientation}/${width}`;
          const host = widget.getBoundingClientRect();
          const stage = items(widget, ".page-stage")[0].getBoundingClientRect();
          const page = widget.activePage.getBoundingClientRect();
          assert.closeTo(host.width, width, 1, `outer widget is resized: ${context}`);
          assert.closeTo(page.width, stage.width, 1, `page fills the available column: ${context}`);
          assert.closeTo(page.width / page.height, orientation === "portrait" ? 9 / 16 : 16 / 9, 0.01, `page ratio: ${context}`);
          if(type === "tabs") {
            const header = items(widget, '[part="tabs"]')[0].getBoundingClientRect();
            assert.closeTo(header.width, page.width, 1, `tab header matches page width: ${context}`);
            assert.closeTo(header.left, page.left, 1, `tab header aligns with page: ${context}`);
          }
        }
      }
    }
  });

  it("fits fullscreen pages below the actual tab toolbar and colors the surrounding space", async function () {
    const widget = await mount(`<webwriter-pages type="tabs">${pages(3)}</webwriter-pages>`);
    widget.classList.add("ww-fullscreen");
    widget.style.fontSize = "32px";
    const pane = items(widget, '[part="tabs"]')[0];
    pane.style.paddingBlockStart = "2rem";
    for (const orientation of ["landscape", "portrait"] as const) {
      widget.orientation = orientation;
      await widget.updateComplete;
      for (const [width, height] of [[900, 400], [400, 800]]) {
        widget.style.width = `${width}px`;
        widget.style.height = `${height}px`;
        await frame(2);
        const host = widget.getBoundingClientRect();
        const toolbar = pane.getBoundingClientRect();
        const page = widget.activePage.getBoundingClientRect();
        const tabs = items(widget, ".page-tabs-row")[0].getBoundingClientRect();
        const controls = items(widget, ".controls-rows")[0].getBoundingClientRect();
        const active = items(widget, ".page-tab.active")[0].getBoundingClientRect();
        assert.closeTo(toolbar.width, host.width, 1, "bar background spans the widget");
        assert.closeTo(tabs.left, page.left, 1.1, "tabs align with the slide's left edge");
        assert.closeTo(controls.right, page.right, 1.1, "navigation aligns with the slide's right edge");
        assert.closeTo(active.bottom, page.top, 1, "active tab connects to the slide");
        assert.closeTo(parseFloat(getComputedStyle(pane, "::before").inlineSize), page.width, 1, "divider stops at slide edges");
        assert.equal(getComputedStyle(pane).borderBottomColor, "rgba(0, 0, 0, 0)", "no full-width divider");
        assert.closeTo(page.width / page.height, orientation === "portrait" ? 9 / 16 : 16 / 9, 0.01, "page ratio");
        assert.isAtLeast(page.top, toolbar.bottom - 1.1, "page stays below toolbar");
        assert.isAtMost(page.bottom, host.bottom + 1, "page fits vertically");
        assert.isAtLeast(page.left, host.left - 1, "page fits on the left");
        assert.isAtMost(page.right, host.right + 1, "page fits on the right");
        assert.closeTo(toolbar.top - host.top, host.bottom - page.bottom, 1.1, "slide and attached tabs are centered together");
        assert.equal(getComputedStyle(widget).backgroundColor, getComputedStyle(pane).backgroundColor, "letterbox uses the panel color");
      }
    }
  });

  it("shows Carousel navigation in normal and fullscreen view", async function () {
    const widget = await mount(`<webwriter-pages type="pages">${pages(2)}</webwriter-pages>`);
    assert.isNotNull(widget.shadowRoot!.querySelector('[part="actions"]'));
    widget.setAttribute("type", "carousel");
    await widget.updateComplete;
    const overlay = widget.shadowRoot!.querySelector<HTMLElement>(".slide-controls-overlay")!;
    assert.isNull(widget.shadowRoot!.querySelector('[part="actions"]'));
    assert.isNull(overlay.querySelector(".overlay-add-page"), "readers cannot add pages");
    const [previous, next] = overlay.querySelectorAll<HTMLElement>(".controls-section:first-child sl-icon-button");
    const count = () => overlay.querySelector(".pages-index")!.textContent!.replace(/\s/g, "");
    assert.equal(count(), "1/2");
    assert.isTrue(previous.hasAttribute("disabled"));
    next.click();
    await widget.updateComplete;
    assert.equal(count(), "2/2");
    assert.isTrue(next.hasAttribute("disabled"));
    previous.click();
    await widget.updateComplete;
    assert.equal(count(), "1/2");

    Object.defineProperty(widget, "isFullscreen", { configurable: true, get: () => true });
    widget.classList.add("ww-fullscreen");
    widget.style.width = "360px";
    widget.style.height = "640px";
    widget.dir = "rtl";
    widget.requestUpdate();
    await widget.updateComplete;
    await frame(2);
    assert.equal(overlay.querySelector("#fullscreen")!.getAttribute("label"), "Exit fullscreen");
    const stage = widget.shadowRoot!.querySelector(".page-stage")!.getBoundingClientRect();
    const controls = overlay.getBoundingClientRect();
    assert.closeTo(stage.width / stage.height, 16 / 9, 0.01);
    assert.isAtLeast(controls.left, stage.left);
    assert.isAtMost(controls.right, stage.right);
    assert.isAtMost(controls.bottom, stage.bottom);

    widget.type = "tabs";
    await widget.updateComplete;
    assert.isNull(widget.shadowRoot!.querySelector(".slide-controls-overlay"));
    assert.equal(widget.activePageIndex, 0);
  });

  it("opens existing compact Slides as Carousel until an author changes the view", async function () {
    const widget = await mount(`<webwriter-pages hide-pagination type="pages">${pages(2)}</webwriter-pages>`);
    assert.equal(widget.type, "carousel");
    assert.isNotNull(widget.shadowRoot!.querySelector(".slide-controls-overlay"));
    assert.equal(widget.getAttribute("type"), "pages", "loading keeps the authored markup");
    assert.isTrue(widget.hasAttribute("hide-pagination"));

    widget.type = "pages";
    await widget.updateComplete;
    assert.isFalse(widget.hasAttribute("hide-pagination"));
    assert.equal(widget.type, "pages");
    assert.isNotNull(widget.shadowRoot!.querySelector('[part="actions"]'));
    assert.isNull(widget.shadowRoot!.querySelector(".slide-controls-overlay"));
  });

  it("keeps the regular Slides preview pane below the fitted page in fullscreen", async function () {
    const widget = await mount(`<webwriter-pages type="pages">${pages(3)}</webwriter-pages>`);
    const pane = widget.shadowRoot!.querySelector<HTMLElement>('[part="actions"]')!;
    Object.defineProperty(widget, "isFullscreen", { configurable: true, get: () => true });
    widget.classList.add("ww-fullscreen");
    widget.requestUpdate();
    await widget.updateComplete;
    assert.equal(widget.shadowRoot!.querySelector('[part="actions"]'), pane, "fullscreen keeps the same preview pane");
    assert.equal(pane.querySelectorAll(".page-thumb").length, 3);
    assert.equal(pane.querySelector("#fullscreen")!.getAttribute("label"), "Exit fullscreen");
    assert.isNull(widget.shadowRoot!.querySelector(".controls-overlay"));
    pane.querySelectorAll<HTMLButtonElement>(".page-select")[1].click();
    await widget.updateComplete;
    assert.equal(widget.activePageIndex, 1, "preview navigation works in fullscreen");
    for(const direction of ["ltr", "rtl"] as const) {
      widget.dir = direction;
      for(const orientation of ["landscape", "portrait"] as const) {
        widget.orientation = orientation;
        await widget.updateComplete;
        for(const [width, height] of [[1400, 650], [750, 950], [360, 640]]) {
          widget.style.width = `${width}px`;
          widget.style.height = `${height}px`;
          await frame(2);
          const context = `${direction}/${orientation}/${width}x${height}`;
          const host = widget.getBoundingClientRect();
          const page = widget.activePage.getBoundingClientRect();
          const controls = pane.getBoundingClientRect();
          assert.isAbove(controls.width, 0, `controls are visible: ${context}`);
          assert.isAbove(controls.height, 0, `controls are visible: ${context}`);
          assert.closeTo(page.width / page.height, orientation === "portrait" ? 9 / 16 : 16 / 9, 0.01, `page ratio: ${context}`);
          assert.isAtLeast(controls.top, page.bottom - 1, `pane stays below the page: ${context}`);
          assert.closeTo(controls.bottom, host.bottom, 1, `pane sits at the bottom of fullscreen: ${context}`);
          for(const [name, rect] of [["page", page], ["controls", controls]] as const) {
            assert.isAtLeast(rect.left, host.left - 1, `${name} fits on the left: ${context}`);
            assert.isAtMost(rect.right, host.right + 1, `${name} fits on the right: ${context}`);
            assert.isAtLeast(rect.top, host.top - 1, `${name} fits at the top: ${context}`);
            assert.isAtMost(rect.bottom, host.bottom + 1, `${name} fits at the bottom: ${context}`);
          }
        }
      }
    }
  });

  it("places fullscreen after the add pane on the same axis as compact previews", async function () {
    const widget = await mount(`<webwriter-pages type="pages" contenteditable="true">${pages(3)}</webwriter-pages>`);
    for (const width of [300, 520, 720, 1100, 1600]) {
      widget.parentElement!.style.width = `${width}px`;
      await frame(2);
      assert.isNull(widget.shadowRoot!.querySelector(".pages-index"), "the preview pane navigates through thumbnails");
      assert.isNull(widget.shadowRoot!.querySelector('[title="Go to next page"]'), "no regular navigation chevron");
      const add = items(widget, ".add-page")[0].getBoundingClientRect();
      const fullscreen = items(widget, "#fullscreen")[0].getBoundingClientRect();
      const pane = items(widget, '[part="actions"]')[0].getBoundingClientRect();
      const strip = items(widget, ".page-thumbs")[0];
      const preview = items(widget, ".page-thumb")[0].getBoundingClientRect();
      assert.closeTo(preview.height, 64, 1, "previews stay compact");
      assert.closeTo(add.height, preview.height, 1, "add pane matches the preview height");
      if (width < 1100) {
        assert.isAtLeast(fullscreen.left, add.right, "fullscreen is to the right of add");
        assert.closeTo(fullscreen.right, pane.right - 17, 1, "fullscreen stays near the right edge");
        assert.closeTo(fullscreen.top + fullscreen.height / 2, add.top + add.height / 2, 1, "fullscreen is centered beside add");
      } else {
        const center = (rect: DOMRect) => (rect.left + rect.right) / 2;
        assert.isAbove(add.top, preview.bottom, "add is below the previews");
        assert.isAtLeast(fullscreen.top, add.bottom, "fullscreen is below add");
        assert.closeTo(center(add), center(preview), 1, "add and previews share one column");
        assert.closeTo(center(fullscreen), center(preview), 1, "fullscreen is centered in the same column");
        assert.closeTo(fullscreen.bottom, pane.bottom - 9, 1, "fullscreen stays at the bottom");
      }
      const style = getComputedStyle(strip);
      assert.closeTo(preview.width,
        Math.min(64 * 16 / 9, strip.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight)), 1,
        "previews stay narrow at every container width");
    }
    widget.removeAttribute("contenteditable");
    await widget.updateComplete;
    assert.isNull(widget.shadowRoot!.querySelector(".add-page"));
    assert.isNotNull(widget.shadowRoot!.querySelector("#fullscreen"), "readers retain fullscreen access");
  });

  it("scrolls previews vertically beside a wide page and returns them below a narrow page", async function () {
    const widget = await mount(`<webwriter-pages type="pages">${pages(12)}</webwriter-pages>`);
    widget.parentElement!.style.width = "1100px";
    await frame(2);
    const strip = items(widget, ".page-thumbs")[0];
    const pane = items(widget, '[part="actions"]')[0];
    const page = widget.activePage;
    assert.closeTo(pane.getBoundingClientRect().left, page.getBoundingClientRect().right, 1);
    assert.closeTo(pane.getBoundingClientRect().height, page.getBoundingClientRect().height, 1);
    assert.isAbove(strip.scrollHeight, strip.clientHeight, "preview list overflows vertically");
    const fullscreen = items(widget, "#fullscreen")[0];
    const fullscreenTop = fullscreen.getBoundingClientRect().top;
    assert.isAtLeast(fullscreenTop, strip.getBoundingClientRect().bottom, "fullscreen sits below the scroller");
    strip.scrollTop = strip.scrollHeight;
    assert.isAbove(strip.scrollTop, 0, "preview list can scroll");
    assert.equal(fullscreen.getBoundingClientRect().top, fullscreenTop, "scrolling leaves fullscreen in place");
    const button = items<HTMLButtonElement>(widget, "button.page-select").at(-1)!;
    button.focus();
    button.click();
    await until(() => widget.activePageIndex === 11, "last preview selected");
    assert.closeTo(pane.getBoundingClientRect().bottom, widget.getBoundingClientRect().bottom, 1);
    widget.parentElement!.style.width = "720px";
    await frame(2);
    assert.closeTo(pane.getBoundingClientRect().top, widget.activePage.getBoundingClientRect().bottom, 1);
    assert.isAbove(strip.scrollWidth, strip.clientWidth, "preview list now scrolls horizontally");
  });

  it("keeps the preview pane steady when its list starts and stops overflowing", async function () {
    const widget = await mount(`<webwriter-pages type="pages">${pages(1)}</webwriter-pages>`);
    widget.parentElement!.style.width = "720px";
    for (const editing of [false, true]) {
      widget.toggleAttribute("contenteditable", editing);
      await widget.updateComplete;
      for (const orientation of ["landscape", "portrait"] as const) {
        widget.orientation = orientation;
        await widget.updateComplete;
        await frame(2);
        const strip = items(widget, ".page-thumbs")[0];
        const pane = items(widget, '[part="actions"]')[0];
        const first = items(widget, ".page-thumb")[0].getBoundingClientRect();
        const before = pane.getBoundingClientRect();
        assert.isAtMost(strip.scrollWidth, strip.clientWidth, "one preview fits");
        widget.insertAdjacentHTML("beforeend", pages(10));
        await until(() => items(widget, ".page-thumb").length === 11);
        await frame(2);
        assert.isAbove(strip.scrollWidth, strip.clientWidth, "many previews overflow");
        assert.closeTo(pane.getBoundingClientRect().height, before.height, 0.1, "overflow does not resize the pane");
        const after = items(widget, ".page-thumb")[0].getBoundingClientRect();
        assert.closeTo(after.top, first.top, 0.1, "overflow does not move previews");
        assert.closeTo(after.height, orientation === "portrait" ? 96 : 64, 1, "both orientations use compact previews");
        if (editing) assert.closeTo(items(widget, ".add-page")[0].getBoundingClientRect().height, after.height, 1);
        for (const child of [...widget.children].slice(1)) child.remove();
        await until(() => items(widget, ".page-thumb").length === 1);
        await frame(2);
        assert.closeTo(pane.getBoundingClientRect().height, before.height, 0.1, "removing overflow does not resize the pane");
      }
    }
  });

  it("uses native title tooltips and retains accessible labels in both layouts", async function () {
    const widget = await mount(`<webwriter-pages type="pages">${pages(3)}</webwriter-pages>`);
    for (const type of ["pages", "tabs"] as const) {
      widget.type = type;
      await widget.updateComplete;
      assert.isNull(widget.shadowRoot!.querySelector("sl-tooltip, sl-popup"), "no custom tooltip elements");
      for (const button of items<HTMLElement>(widget, "sl-icon-button")) {
        assert.isNotEmpty(button.title, "native title");
        assert.equal(button.title, button.getAttribute("label"), "tooltip matches accessible label");
      }
    }
  });

  it("scrolls long tab lists without changing the page and updates the chevrons at each edge", async function () {
    const widget = await mount(`<webwriter-pages type="tabs">${pages(12)}</webwriter-pages>`);
    widget.parentElement!.style.width = "360px";
    const scroller = items(widget, ".page-tabs-wrapper")[0];
    const backward = items<any>(widget, ".tabs-scroll-backward")[0];
    const forward = items<any>(widget, ".tabs-scroll-forward")[0];
    await until(() => !forward.disabled, "forward scrolling available");
    assert.isTrue(backward.disabled, "backward disabled at start");
    assert.isNull(widget.shadowRoot!.querySelector(".pages-index"), "tabs have no page pagination");
    forward.click();
    await until(() => scroller.scrollLeft > 0, "tab list scrolled forward");
    assert.equal(widget.activePageIndex, 0, "scrolling does not select another page");
    scroller.scrollLeft = scroller.scrollWidth;
    await until(() => forward.disabled && !backward.disabled, "forward disabled at end");
    const end = scroller.scrollLeft;
    backward.click();
    await until(() => scroller.scrollLeft < end, "tab list scrolled backward");
    assert.equal(widget.activePageIndex, 0);
    widget.parentElement!.style.width = "2400px";
    await until(() => backward.disabled && forward.disabled, "both disabled when the list fits");
    widget.dir = "rtl";
    widget.parentElement!.style.width = "360px";
    await until(() => !forward.disabled, "RTL list overflows");
    scroller.scrollLeft = 0;
    forward.click();
    await until(() => scroller.scrollLeft < 0, "RTL list scrolls in reading direction");
    assert.equal(widget.activePageIndex, 0);
  });

  it("refreshes tab scrolling after direct DOM changes and reconnection", async function () {
    const widget = await mount(`<webwriter-pages type="tabs">${pages(1)}</webwriter-pages>`);
    const parent = widget.parentElement!;
    parent.style.width = "360px";
    const forward = () => items<any>(widget, ".tabs-scroll-forward")[0];
    await until(() => forward().disabled, "single tab fits");
    widget.insertAdjacentHTML("beforeend", pages(12).replaceAll('id="s', 'id="r'));
    await until(() => !forward().disabled, "directly inserted tabs overflow");
    [...widget.children].slice(1).forEach(child => child.remove());
    await until(() => forward().disabled, "removed tabs fit again");
    widget.remove();
    parent.append(widget);
    widget.insertAdjacentHTML("beforeend", pages(12).replaceAll('id="s', 'id="r'));
    await until(() => !forward().disabled, "scroll state resumes after reconnection");
    assert.equal(widget.activePageIndex, 0);
  });

  it("follows the mode when the contenteditable attribute changes", async function () {
    const widget = await mount(`<webwriter-pages type="pages">${pages(3)}</webwriter-pages>`);
    assert.equal(items(widget, "[data-ww-drag]").length, 0);
    widget.setAttribute("contenteditable", "");
    await until(() => items(widget, "[data-ww-drag]").length === 3, "markers after entering edit mode");
    widget.removeAttribute("contenteditable");
    await until(() => items(widget, "[data-ww-drag]").length === 0, "markers after leaving edit mode");
  });

  it("leaves no listener behind when a sequence of pages is removed", async function () {
    const widget = await mount(`<webwriter-pages type="pages">${pages(2)}</webwriter-pages>`);
    widget.parentElement!.remove();
    await frame(2);
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowRight" }));
    assert.equal(widget.activePageIndex, 0);
  });
});

mocha.run();

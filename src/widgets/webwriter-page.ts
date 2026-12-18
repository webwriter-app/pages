/** Module imports */
import { html, css, nothing, type PropertyValues } from "lit";
import { widgetInternals, LitElementWw } from "@webwriter/lit";
import { customElement, property, state } from "lit/decorators.js";

import "@webwriter/lit/shoelace.css";
import "../components/page-media.css";

/**
 * One page of a `webwriter-pages` or `webwriter-slides` widget, used only as its direct child. It holds ordinary flow content
 * (headings, paragraphs, lists, tables, media, other widgets). Slides clip overflow. Other views scroll.
 * Outside full-page slides, a page containing only an image, picture, video, audio, SVG, canvas, iframe, embed or object
 * has no padding and shows that media at full page size, scaled to fit without stretching or cropping.
 *
 * @slot - The page content: flow content such as headings, paragraphs, lists, media and widgets.
 */
@customElement("webwriter-page")
export class WebwriterPage extends LitElementWw {
    #internals = widgetInternals(this);

    /**
     * Runtime state set by the parent: true while this page is the one shown. Not reflected and overwritten on
     * every update, so do not write it in markup.
     */
    @property({ type: Boolean, attribute: true })
    accessor active = false;

    /**
     * Plain-text page name for its tab, its Branches graph node and as the default text of choices leading here;
     * empty shows "Page N". Not shown in Slides or Carousel. Converting to `details` uses it as the summary.
     */
    @property({ type: String, reflect: true, useDefault: true })
    accessor label = "";

    /**
     * Branches only: unique ID of this page that choices and `start-page` refer to, made of letters, digits, `-` and
     * `_` (e.g. `intro`); other characters make it invalid. In the Branches editor, missing or duplicate keys get a
     * generated `page-…` key.
     */
    @property({ type: String, attribute: "page-key", reflect: true, useDefault: true })
    accessor pageKey = "";

    /**
     * Branches only: JSON array of choices, e.g. `[{"target":"lab","label":"Go to the lab"}]`; each needs `target`,
     * another page's `page-key`, and `label`, the button text (`""`: the target's label). Choices to missing pages and
     * repeated targets are skipped. Conditions: see "Choice conditions" in the notes. Write `&quot;` for each `"`
     * inside a double-quoted value, or put the value in single quotes and write an apostrophe in a label as `&#39;`.
     * One raw quote of the enclosing kind ends the attribute early; a value that is not valid JSON shows no choices.
     */
    @property({ type: String, reflect: true, useDefault: true })
    accessor branches = "";

    /**
     * Branches editor only: horizontal position of this page's node in graph pixels (nodes are up to 200 wide, so
     * space columns about 300 apart). Absent coordinates use a three-column grid; overlapping nodes are shifted on
     * display.
     */
    @property({ type: Number, attribute: "node-x", reflect: true, useDefault: true })
    accessor nodeX: number | undefined = undefined;

    /**
     * Branches editor only: vertical position of this page's node in graph pixels (space rows about 150 apart).
     * Absent coordinates use a three-column grid.
     */
    @property({ type: Number, attribute: "node-y", reflect: true, useDefault: true })
    accessor nodeY: number | undefined = undefined;

    /**
     * Editor-generated preview of the page as an image data URI, shown in the Slides thumbnail strip and recaptured
     * each time the page is shown. Omit it when authoring; until it is captured the thumbnail stays blank.
     */
    @property({ type: String, attribute: true, reflect: true, useDefault: true })
    accessor thumbnail = "";

    static styles = css`
        :host {
            --ww-widget-max: none;
            --ww-hover-outline: none;
            height: 100%;
            width: 100%;
            padding: var(--sl-spacing-small);
            box-sizing: border-box;
            display: block;
            overflow-y: auto;
            overflow-x: hidden;
            scrollbar-width: thin;
            border: var(--sl-panel-border-width) solid var(--sl-panel-border-color);
            border-radius: var(--sl-border-radius-medium);
        }

        .reader { display: contents; }

        @media screen {
            .reader[tabindex] { display: flow-root; scroll-margin-block: var(--sl-spacing-small); }
            .reader:focus-visible { outline: var(--sl-focus-ring, 2px solid Highlight); outline-offset: 2px; }
        }
    `;

    @state() private accessor scrollable = false;

    #resize = new ResizeObserver(() => {
        this.scrollable = this.clientHeight > 0 && this.scrollHeight > this.clientHeight + 1
            && getComputedStyle(this).overflowY === "auto";
    });

    #observeScroll = () => {
        this.#resize.disconnect();
        if (!this.isConnected || !this.active || this.editable) return;
        this.#resize.observe(this);
        for (const child of this.children) this.#resize.observe(child);
    };

    connectedCallback() {
        super.connectedCallback();
        this.requestUpdate();
    }

    disconnectedCallback() {
        this.#resize.disconnect();
        super.disconnectedCallback();
    }

    protected updated(changed: PropertyValues) {
        // Page navigation is local display state, not an authored edit or undo step.
        if (this.active) this.#internals.states.add("ww-page-active");
        else this.#internals.states.delete("ww-page-active");
        // Reconnecting the observer in response to its own measurement would start another resize loop.
        if (changed.size === 1 && changed.has("scrollable")) return;
        this.#observeScroll();
    }

    render(): unknown {
        // The host keeps its native scroll position and reading progress. Only the shadow group joins the tab order.
        const reading = this.active && !this.editable && this.scrollable;
        return html`<div class="reader" tabindex=${reading ? "0" : nothing} role=${reading ? "group" : nothing}
            aria-label=${reading && this.label ? this.label : nothing}><slot @slotchange=${this.#observeScroll}></slot></div>`;
    }
}

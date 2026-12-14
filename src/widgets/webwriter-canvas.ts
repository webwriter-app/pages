import { css, html } from "lit";
import { customElement } from "lit/decorators.js";
import { LitElementWw } from "@webwriter/lit";
import { layoutBlockStyles } from "../components/layout-block.styles";
import { isDocumentCanvas, mountCanvasReading, mountCanvasViewport, type CanvasViewport, type CanvasViewportContext } from "../components/mount-canvas-viewport";

/**
 * Arrange text, media and widgets freely on a single canvas.
 * @slot - Positioned items in reading order.
 */
@customElement("webwriter-canvas")
export class WebwriterCanvas extends LitElementWw {
    get editingSurface() { return this; }

    #internals = this.attachInternals();
    #reader: CanvasViewport | null = null;
    #editingViewport: CanvasViewport | null = null;
    #observer: MutationObserver | null = null;

    override connectedCallback() {
        super.connectedCallback();
        const body = this.ownerDocument.body;
        if (body && this.parentElement === body) {
            this.#observer = new MutationObserver(this.#updateReader);
            this.#observer.observe(body, { childList: true, subtree: true, characterData: true,
                attributes: true, attributeFilter: ["role", "contenteditable"] });
        }
    }

    override disconnectedCallback() {
        this.#observer?.disconnect();
        this.#observer = null;
        this.#reader?.destroy();
        this.#reader = null;
        this.#editingViewport?.destroy();
        super.disconnectedCallback();
    }

    protected override updated() { this.#updateReader(); }

    #updateReader = () => {
        if (this.#editingViewport || this.ownerDocument.designMode === "on" || this.editable || !isDocumentCanvas(this)
            || Boolean(this.ownerDocument.head.querySelector('script[data-webwriter-surface="webwriter-canvas"]'))) {
            this.#reader?.destroy();
            this.#reader = null;
            return;
        }
        const layer = this.shadowRoot;
        const slot = layer?.querySelector<HTMLSlotElement>("slot:not([name])");
        if (!this.#reader && slot && layer && this.ownerDocument.defaultView) {
            this.#reader = mountCanvasReading(this, layer, slot, (name, active) => {
                if (active) this.#internals.states.add(name);
                else this.#internals.states.delete(name);
            });
        }
    };

    /** Host-managed editing and standalone reading share this widget's viewport. */
    mountLayoutViewport(context: CanvasViewportContext): CanvasViewport | null {
        if (!isDocumentCanvas(this)) return null;
        this.#reader?.destroy();
        this.#reader = null;
        this.#editingViewport?.destroy();
        const viewport = mountCanvasViewport(this, context);
        const destroy = viewport.destroy.bind(viewport);
        viewport.destroy = () => {
            destroy();
            if (this.#editingViewport === viewport) this.#editingViewport = null;
        };
        return this.#editingViewport = viewport;
    }

    get surfaceOptions() {
        return {
            emptyHint: "Double click / long tap to insert text, or drop content anywhere",
            grid: { spacing: 20, visible: "always" },
            removeEmptyText: true,
            resizeHeight: true,
        } as const;
    }

    static styles = css`
        ${layoutBlockStyles}
        :host {
            display: block;
            position: relative;
            isolation: isolate;
        }
        :host(:not([role~="document"])) {
            block-size: 20rem;
            /* Center each dot on an authored multiple of the grid spacing. */
            background-position: -10px -10px;
            background-image: radial-gradient(#ccd7e3 1px, transparent 1px);
            background-size: 20px 20px;
            background-attachment: local;
            /* Document themes may turn off repetition for widget backgrounds. */
            background-repeat: repeat !important;
        }
        /* The full-page viewer moves the whole surface, including negative coordinates. */
        :host([role~="document"]) {
            overflow: visible !important;
            background: transparent !important;
            padding: 0 !important;
        }
        ::slotted(*) { position: absolute; }
        ::slotted(details:not([is])) { transform-origin: 50% 0; background-color: white; }
        ::slotted(p:not([is])) { inline-size: max-content; min-inline-size: 25px; max-inline-size: none; }
        ::slotted(div.ww-canvas-starting-view:not([is])) { visibility: hidden; pointer-events: none; }
    `;

    render() { return html`<slot></slot>`; }
}

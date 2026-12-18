import { css, html } from "lit";
import { customElement } from "lit/decorators.js";
import { widgetInternals, LitElementWw } from "@webwriter/lit";
import { layoutBlockStyles } from "../components/layout-block.styles";
import { isDocumentCanvas, mountCanvasReading, mountCanvasViewport, type CanvasViewport, type CanvasViewportContext } from "../components/mount-canvas-viewport";

/**
 * Arrange text, media and widgets freely on a single canvas.
 * @slot - Positioned items in reading order.
 */
@customElement("webwriter-canvas")
export class WebwriterCanvas extends LitElementWw {
    /** Expose the canvas surface, grid and editor viewport. */
    readonly layoutController = {
        surface: this,
        surfaceOptions: {
            emptyHint: "Double click / long tap to insert text, or drop content anywhere",
            grid: { spacing: 20, visible: "always" },
            removeEmptyText: true,
            resizeHeight: true,
        } as const,
        mountViewport: (context: CanvasViewportContext) => this.#mountViewport(context),
    };

    #internals = widgetInternals(this);
    #readerLifetime: AbortController | null = null;
    #editingLifetime: AbortController | null = null;
    #observer: MutationObserver | null = null;

    override connectedCallback() {
        super.connectedCallback();
        const body = this.ownerDocument.body;
        if (body && this.parentElement === body) {
            this.#observer = new MutationObserver(this.#updateReader);
            this.#observer.observe(body, { childList: true, subtree: true, characterData: true,
                attributes: true, attributeFilter: ["role", "contenteditable"] });
            this.#updateReader();
        }
    }

    override disconnectedCallback() {
        this.#observer?.disconnect();
        this.#observer = null;
        this.#stopReader();
        this.#editingLifetime?.abort();
        super.disconnectedCallback();
    }

    protected override updated() { this.#updateReader(); }

    #stopReader() {
        this.#readerLifetime?.abort();
        this.#readerLifetime = null;
    }

    #updateReader = () => {
        if (this.#editingLifetime || this.ownerDocument.designMode === "on" || this.editable || !isDocumentCanvas(this)
            || Boolean(this.ownerDocument.head.querySelector('script[data-webwriter-surface="webwriter-canvas"]'))) {
            this.#stopReader();
            return;
        }
        const layer = this.shadowRoot;
        const slot = layer?.querySelector<HTMLSlotElement>("slot:not([name])");
        if (!this.#readerLifetime && slot && layer && this.ownerDocument.defaultView) {
            const lifetime = new AbortController();
            this.#readerLifetime = lifetime;
            try {
                mountCanvasReading(this, layer, slot, lifetime.signal, (name, active) => {
                    if (active) this.#internals.states.add(name);
                    else this.#internals.states.delete(name);
                });
            }
            catch (error) {
                this.#stopReader();
                throw error;
            }
        }
    };

    /** Host-managed editing and standalone reading share this widget's viewport. */
    #mountViewport(context: CanvasViewportContext): CanvasViewport | null {
        if (context.signal.aborted || !isDocumentCanvas(this)) return null;
        this.#stopReader();
        this.#editingLifetime?.abort();
        const lifetime = new AbortController();
        const signal = AbortSignal.any([context.signal, lifetime.signal]);
        this.#editingLifetime = lifetime;
        signal.addEventListener("abort", () => {
            if (this.#editingLifetime === lifetime) this.#editingLifetime = null;
        }, { once: true });
        try {
            return mountCanvasViewport(this, { ...context, signal });
        }
        catch (error) {
            lifetime.abort();
            throw error;
        }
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

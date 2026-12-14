import { customElement } from "lit/decorators.js";
import { WebwriterPages } from "./webwriter-pages";
import "./webwriter-page";

/**
 * A presentation with one direct webwriter-page child per slide.
 * @slot - Slides in reading order.
 */
@customElement("webwriter-slides")
export class WebwriterSlides extends WebwriterPages {
    static override options = { completionIndicators: WebwriterPages.options.completionIndicators };

    override get type() { return "pages" as const; }

    get surfaceOptions() {
        return {
            emptyHint: this.activePageIndex === 0 ? "Double click / long tap to insert text, or drop content anywhere" : null,
            grid: { spacing: 20, visible: "drag" },
            removeEmptyText: true,
        } as const;
    }

    #fragmentWindow?: Window;

    override connectedCallback() {
        super.connectedCallback();
        this.#fragmentWindow = this.ownerDocument.defaultView ?? undefined;
        this.#fragmentWindow?.addEventListener("hashchange", this.#revealFragment);
        this.#fragmentWindow?.addEventListener("popstate", this.#revealFragment);
        this.#revealFragment();
    }

    override disconnectedCallback() {
        this.#fragmentWindow?.removeEventListener("hashchange", this.#revealFragment);
        this.#fragmentWindow?.removeEventListener("popstate", this.#revealFragment);
        this.#fragmentWindow = undefined;
        super.disconnectedCallback();
    }

    /** Reveal authored targets on another slide before scrolling to them.
     * Migrated native decks keep their original slide and content IDs. */
    #revealFragment = async () => {
        const hash = this.#fragmentWindow?.location.hash;
        if (!hash || hash === "#") return;
        // The default slot must exist before reading its assigned pages.
        await this.updateComplete;
        if (!this.isConnected || this.#fragmentWindow?.location.hash !== hash) return;
        let id: string;
        try { id = decodeURIComponent(hash.slice(1)); }
        catch { return; }
        const target = this.ownerDocument.getElementById(id);
        const index = target ? this.pages.findIndex(page => page.contains(target)) : -1;
        if (!target || index === -1) return;
        if (index !== this.activePageIndex) this.changePage(index);
        await this.updateComplete;
        if (this.isConnected && this.activePage?.contains(target) && this.#fragmentWindow?.location.hash === hash) {
            target.scrollIntoView({ block: "nearest", inline: "nearest" });
        }
    };

    /** Ignore the generated thumbnail when checking whether a new deck is empty. */
    override get layoutState() {
        return { defaultAttributes: [], surfaceDefaultAttributes: ["thumbnail"] };
    }
}

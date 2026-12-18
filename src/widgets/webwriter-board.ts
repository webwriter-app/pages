import { css, html } from "lit";
import { customElement } from "lit/decorators.js";
import { widgetInternals, LitElementWw } from "@webwriter/lit";
import { localizer } from "@webwriter/lit/localize";
import { sourceLocale, targetLocales } from "../../localization/generated/locale-codes.js";
import { boardEditing } from "../components/board-editing";
import { observeBoardPrint } from "../components/board-print";
import "../components/board.css";
import { layoutBlockStyles } from "../components/layout-block.styles";

/**
 * Arrange cards in columns and groups on a horizontally scrolling board.
 * @slot - Board columns and groups in reading order.
 */
@customElement("webwriter-board")
export class WebwriterBoard extends LitElementWw {
    #internals = widgetInternals(this);
    #stopPrint: (() => void) | null = null;
    #controller: { structuralEditing: ReturnType<typeof boardEditing> } | null = null;
    localize = localizer(this, {
        sourceLocale,
        targetLocales,
        load: locale => import(`../../localization/generated/${locale}.ts`),
        drawer: true,
    });

    get editorStates() { return this.#internals.states; }

    /** Supplies structural commands and editing scopes to WebWriter. */
    get layoutController() {
        return this.#controller ??= { structuralEditing: boardEditing(this, this.localize.msg) };
    }

    connectedCallback() {
        super.connectedCallback();
        this.editorStates.add("ww-structured-layout");
        this.#stopPrint ??= observeBoardPrint(this);
    }

    disconnectedCallback() {
        this.#stopPrint?.();
        this.#stopPrint = null;
        this.#controller = null;
        super.disconnectedCallback();
    }

    static styles = css`
        ${layoutBlockStyles}
        :host {
            display: flex !important;
            container-type: inline-size;
            align-items: flex-start;
            gap: 1rem;
            padding: 1.25rem;
            background: #f2f2f2;
        }
        :host([hidden]) { display: none !important; }
        @media screen {
            :host([role~="document"]) {
                padding: 1.25rem !important;
            }
        }
        @media print {
            :host(:not([hidden])) {
                display: block !important;
                block-size: auto !important;
                padding: 0 !important;
                overflow: visible !important;
                border: 0;
            }
        }
        slot { display: contents; }
    `;

    render() { return html`<slot></slot>`; }
}

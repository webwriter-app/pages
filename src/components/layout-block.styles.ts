import { css } from "lit";

export const layoutBlockStyles = css`
    :host {
        box-sizing: border-box;
        min-inline-size: 0;
        overflow: auto;
    }
    :host(:not([role~="document"])) {
        border: var(--sl-panel-border-width, 1px) solid var(--sl-panel-border-color, #ddd);
        border-radius: var(--sl-border-radius-medium, 6px);
    }
`;

import { customElement } from "lit/decorators.js";
import { WebwriterPages } from "./webwriter-pages";
import "./webwriter-branching-page";

/**
 * A scenario in which readers follow choices from the start page to other pages.
 * @slot - Direct webwriter-branching-page children with unique page-key values.
 */
@customElement("webwriter-branching-scenario")
export class WebwriterBranchingScenario extends WebwriterPages {
    override get options() { return this.pageActions; }

    override get type() { return "branches" as const; }
    protected override get pageTag() { return "webwriter-branching-page"; }
    override get layoutController() {
        return { surface: null, state: { defaultAttributes: [], surfaceDefaultAttributes: [] } };
    }
}

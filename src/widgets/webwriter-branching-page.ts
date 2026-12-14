import { customElement } from "lit/decorators.js";
import { WebwriterPage } from "./webwriter-page";

/**
 * One destination in a branching scenario. Its page-key identifies the destination
 * and its branches list the choices available to readers.
 * @slot - The page content.
 */
@customElement("webwriter-branching-page")
export class WebwriterBranchingPage extends WebwriterPage {}

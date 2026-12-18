type Point = {x: number, y: number};
type Rect = Pick<DOMRectReadOnly, "left" | "top" | "right" | "bottom">;
type Operation = "zoom-in" | "zoom-out" | "actual-size" | "fit-content";
type ViewAction = "save-starting-view" | "show-starting-view" | "delete-starting-view";

export interface CanvasViewportContext {
    readonly signal: AbortSignal;
    readonly cameraSlot: HTMLSlotElement;
    readonly layer: ShadowRoot;
    addControl(element: Element): void;
    onChange(): void;
    toggleHand(): void;
    setPanning(active: boolean): void;
    translate(source: string): string;
    localize(element: Element, apply: () => void): void;
    isAuthoredMutation(record: MutationRecord): boolean;
    edit?: {
        allows(permission: "select" | "insert" | "delete" | "move" | "style", element: Element): boolean;
        change<T>(apply: () => T): T;
        remove(element: Element): void;
    };
}

export interface CanvasViewport extends EventListenerObject {
    readonly surface: HTMLElement;
    readonly active: boolean;
    readonly zoom: number;
    readonly panSurface?: HTMLElement | null;
    clientPoint(clientX: number, clientY: number): Point;
    reveal(rect: Rect): void;
    panAtEdge(point: Point): boolean;
    navigate(operation: Operation): void;
    setHand(active: boolean): void;
    handleEvent(event: Event, options?: { allowStart?: boolean; respectScrollContainers?: boolean }): boolean;
    cancelGestures(...gestures: ("pan" | "pinch" | "wheel")[]): void;
    setMinimapRefreshPaused(paused: boolean): void;
    runViewAction(action: ViewAction): boolean;
    refresh(showControls: boolean): void;
}

export function isDocumentCanvas(host: HTMLElement): boolean;
export function mountCanvasViewport(host: HTMLElement, context: CanvasViewportContext): CanvasViewport;
export function mountCanvasReading(
    host: HTMLElement, layer: ShadowRoot, cameraSlot: HTMLSlotElement, signal: AbortSignal,
    setState: (name: string, active: boolean) => void,
): CanvasViewport;

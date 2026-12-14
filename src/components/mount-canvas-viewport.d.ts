type Point = {x: number, y: number};
type Rect = Pick<DOMRectReadOnly, "left" | "top" | "right" | "bottom">;
type Operation = "zoom-in" | "zoom-out" | "actual-size" | "fit-content";
type ViewAction = "save-starting-view" | "show-starting-view" | "delete-starting-view";

export interface CanvasViewportContext {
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

export interface CanvasViewport {
    readonly surface: HTMLElement;
    readonly active: boolean;
    readonly zoom: number;
    readonly panSurface?: HTMLElement | null;
    clientPoint(clientX: number, clientY: number): Point;
    reveal(rect: Rect): void;
    panAtEdge(point: Point): boolean;
    navigate(operation: Operation): void;
    setHand(active: boolean): void;
    startPan(event: PointerEvent): void;
    movePan(event: PointerEvent): void;
    endPan(event: PointerEvent): void;
    stopPan(pointerId?: number): void;
    startPinch(event: TouchEvent, ownsStart: boolean): boolean;
    movePinch(event: TouchEvent): void;
    endPinch(event?: TouchEvent): void;
    continuesWheelPan(event: WheelEvent): boolean;
    stopWheelPan(): void;
    wheel(event: WheelEvent, respectScrollContainers?: boolean): boolean;
    setMinimapRefreshPaused(paused: boolean): void;
    runViewAction(action: ViewAction): boolean;
    refresh(showControls: boolean): void;
    destroy(): void;
}

export function isDocumentCanvas(host: HTMLElement): boolean;
export function mountCanvasViewport(host: HTMLElement, context: CanvasViewportContext): CanvasViewport;
export function mountCanvasReading(
    host: HTMLElement, layer: ShadowRoot, cameraSlot: HTMLSlotElement, setState: (name: string, active: boolean) => void,
): CanvasViewport;

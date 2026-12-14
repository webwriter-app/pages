import {CanvasViewport, canvasControlsStyles, canvasIcons, canvasStartingView, createCanvasBackground, createCanvasPanSurface, groupCanvasZoomPresets} from "./canvas-viewport.js"
import canvasReaderCopy from "./canvas-reader-copy.json"

// Loading the rasterizer only when the minimap opens keeps the initial Canvas
// widget small and uses the same offline bundle in the editor and exports.
const loadSnapdom = () => import("@zumer/snapdom").then(module => module.snapdom)

const noContent = element => !element.localName.includes("-")
  && !element.hasAttribute("is")
  && !element.matches("img,video,audio,iframe,embed,object,canvas,svg,math,hr,input,select,textarea,button,meter,progress,details")
  && [...element.childNodes].every(isEmptyDocumentNode)

const isEmptyDocumentNode = node => node.nodeType === Node.ELEMENT_NODE
  ? node.matches("script,style,link,meta,template") || noContent(node)
  : node.nodeType !== Node.TEXT_NODE || !node.textContent.trim()

export function isDocumentCanvas(host) {
  return host.isConnected && host.parentElement === host.ownerDocument.body
    && host.matches('[role~="document"]')
    && [...host.parentNode.childNodes].every(node => node === host || isEmptyDocumentNode(node))
}

function writeBounds(frame, {x, y, width, height}) {
  frame.classList.remove("ww-float-left", "ww-float-right", "ww-float-none")
  for(const name of ["inset", "inset-inline", "inset-block", "inset-inline-start", "inset-inline-end", "inset-block-start", "inset-block-end",
    "inline-size", "min-inline-size", "max-inline-size", "block-size", "min-block-size", "max-block-size", "aspect-ratio", "float", "z-index"]) {
    frame.style.removeProperty(name)
  }
  Object.assign(frame.style, {position: "absolute", left: `${x}px`, top: `${y}px`, width: `${width}px`, height: `${height}px`,
    right: "auto", bottom: "auto", minWidth: "0", minHeight: "0", maxWidth: "none", maxHeight: "none",
    boxSizing: "border-box", margin: "0", padding: "0", border: "0", transform: "none", rotate: "none", scale: "none", translate: "none"})
}

function startingViewEditing(host, viewport, edit, translate) {
  const canFrame = (permission, frame) => viewport.active && frame.isConnected && frame === canvasStartingView(host) && edit.allows(permission, frame)
  const add = () => {
    const existing = canvasStartingView(host)
    if(!viewport.active || !edit.allows(existing ? "style" : "insert", existing ?? host)) return false
    const frame = existing ?? host.ownerDocument.createElement("div")
    edit.change(() => {
      if(!existing) frame.className = "ww-canvas-starting-view"
      if(!frame.hasAttribute("aria-label")) frame.setAttribute("aria-label", translate("Starting view"))
      writeBounds(frame, {...viewport.clientPoint(0, 0), width: innerWidth / viewport.zoom, height: innerHeight / viewport.zoom})
      if(!existing) host.append(frame)
    })
    viewport.updateStartingView()
    return true
  }
  const remove = () => {
    const frame = canvasStartingView(host)
    if(!frame || !canFrame("delete", frame)) return false
    edit.change(() => edit.remove(frame))
    viewport.updateStartingView()
    return true
  }
  return {
    add, remove,
    canAdd: () => edit.allows("insert", host),
    canRemove: frame => canFrame("delete", frame),
    canSelect: frame => canFrame("select", frame),
    canMove: frame => canFrame("select", frame) && canFrame("move", frame),
    canResize: frame => canFrame("select", frame) && canFrame("style", frame),
    move: (frame, offset) => {
      if(!canFrame("select", frame) || !canFrame("move", frame)) return
      edit.change(() => {
        const style = getComputedStyle(frame)
        for(const [near, far, delta] of [["left", "right", offset.x], ["top", "bottom", offset.y]]) {
          if(!delta) continue
          const a = parseFloat(style[near]), b = parseFloat(style[far])
          if(Number.isFinite(a) || !Number.isFinite(b)) frame.style[near] = `${(Number.isFinite(a) ? a : 0) + delta}px`
          if(Number.isFinite(b)) frame.style[far] = `${b - delta}px`
        }
      })
    },
    resize: (frame, bounds) => {
      if(canFrame("select", frame) && canFrame("style", frame)) edit.change(() => writeBounds(frame, bounds))
    },
  }
}

export function mountCanvasViewport(host, context, forReader = false) {
  const {cameraSlot, layer, translate, localize, edit} = context
  const doc = host.ownerDocument, view = doc.defaultView
  const background = createCanvasBackground()
  const panSurface = createCanvasPanSurface()
  const controls = doc.createElement("div")
  const toolbar = doc.createElement("div")
  controls.className = "ww-canvas-controls ww-canvas-viewer-controls"
  controls.setAttribute("part", "canvas-controls")
  controls.setAttribute("contenteditable", "false")
  controls.setAttribute("role", "toolbar")
  toolbar.className = "ww-canvas-toolbar"
  controls.append(toolbar)
  localize(controls, () => controls.setAttribute("aria-label", translate("Document canvas")))
  const sheet = new CSSStyleSheet()
  sheet.replaceSync(canvasControlsStyles)
  layer.adoptedStyleSheets = [...layer.adoptedStyleSheets, sheet]
  context.addControl(background)
  context.addControl(panSurface)
  context.addControl(controls)
  const viewport = new CanvasViewport(host, cameraSlot, background, controls, panSurface, {
    onChange: context.onChange, onPanning: context.setPanning, loadSnapdom,
    isAuthoredMutation: context.isAuthoredMutation, translate, localize,
  })
  const editing = edit && startingViewEditing(host, viewport, edit, translate)
  const button = (name, title) => {
    const el = doc.createElement("button")
    el.type = "button"
    el.name = name
    localize(el, () => {
      el.title = translate(title)
      el.setAttribute("aria-label", el.title)
    })
    toolbar.append(el)
    return el
  }
  const hand = button("hand", "Toggle hand tool (middle-drag also pans)")
  hand.innerHTML = canvasIcons.hand
  hand.setAttribute("aria-pressed", "false")
  button("zoom-out", "Zoom out").innerHTML = canvasIcons.zoomOut
  toolbar.append(doc.createElement("output"))
  button("zoom-in", "Zoom in").innerHTML = canvasIcons.zoomIn
  toolbar.append(groupCanvasZoomPresets(button("actual-size", "Reset zoom to 100%"), button("fit-content", "Fit to view"), translate, localize))
  const setHand = viewport.setHand
  viewport.setHand = active => {
    setHand.call(viewport, active)
    hand.setAttribute("aria-pressed", String(active))
  }
  hand.addEventListener("click", () => {
    if(forReader) {
      viewport.setHand(!viewport.hand)
      if(!viewport.hand) viewport.stopPan()
      viewport.stopWheelPan()
    }
    else context.toggleHand()
  })
  for(const operation of ["zoom-in", "zoom-out", "actual-size", "fit-content"]) {
    toolbar.querySelector(`button[name="${operation}"]`)?.addEventListener("click", () => {
      viewport.stopWheelPan()
      viewport.navigate(operation)
    })
  }
  viewport.runViewAction = action => {
    if(action === "save-starting-view") return editing?.add() ?? false
    if(action === "delete-starting-view") return editing?.remove() ?? false
    if(action !== "show-starting-view") return false
    viewport.stopWheelPan()
    return viewport.startView()
  }
  viewport.refresh = showControls => {
    controls.hidden = !showControls
    viewport.updateStartingView()
  }
  if(!viewport.startView()) {
    if(forReader) viewport.fit()
    else viewport.applyCamera()
  }
  viewport.revealFragment()
  viewport.mountMinimap(toolbar, editing)

  const printSheet = new CSSStyleSheet()
  const preparePrint = () => {
    const boxes = viewport.items().filter(item => getComputedStyle(item).visibility !== "hidden")
      .map(item => item.getBoundingClientRect()).filter(rect => rect.width || rect.height)
    if(!boxes.length) return
    const {x: left, y: top} = viewport.clientPoint(Math.min(...boxes.map(box => box.left)), Math.min(...boxes.map(box => box.top)))
    const {x: right, y: bottom} = viewport.clientPoint(Math.max(...boxes.map(box => box.right)), Math.max(...boxes.map(box => box.bottom)))
    const scale = `min(1, calc(100vw / ${Math.max(1, right - left)}px), calc(100vh / ${Math.max(1, bottom - top)}px))`
    printSheet.replaceSync(`@media print {
      [part="canvas-background"], .ww-canvas-controls, [part~=canvas-pan-surface] { display: none !important; }
      slot:not([name]) { display:block !important; position:absolute !important; inset:0 auto auto 0 !important;
        transform:scale(${scale}) translate(${-left}px,${-top}px) !important; transform-origin:0 0 !important; zoom:1 !important; }
    }`)
    if(!layer.adoptedStyleSheets.includes(printSheet)) layer.adoptedStyleSheets = [...layer.adoptedStyleSheets, printSheet]
  }
  const clearPrint = () => {
    layer.adoptedStyleSheets = layer.adoptedStyleSheets.filter(item => item !== printSheet)
  }
  view.addEventListener("beforeprint", preparePrint)
  view.addEventListener("afterprint", clearPrint)
  const destroy = viewport.destroy
  viewport.destroy = () => {
    if(viewport.destroyed) return
    destroy.call(viewport)
    view.removeEventListener("beforeprint", preparePrint)
    view.removeEventListener("afterprint", clearPrint)
    clearPrint()
    controls.remove()
    background.remove()
    panSurface.remove()
    layer.adoptedStyleSheets = layer.adoptedStyleSheets.filter(item => item !== sheet)
  }
  return viewport
}

export function mountCanvasReading(host, layer, cameraSlot, setState) {
  const doc = host.ownerDocument, view = doc.defaultView
  const language = host.lang.toLowerCase(), base = language.split("-")[0]
  const translate = source => canvasReaderCopy[language]?.[source] ?? canvasReaderCopy[base]?.[source] ?? source
  const viewport = mountCanvasViewport(host, {cameraSlot, layer, addControl: el => layer.append(el),
    onChange: () => {}, setPanning: active => setState("ww-viewport-panning", active), translate,
    localize: (_element, apply) => apply()}, true)
  const background = () => viewport.panSurface
  const onBackground = origin => origin === background() || origin === cameraSlot || origin === host || origin === doc.body || origin === doc.documentElement
  const ownEvent = event => {
    const origin = event.composedPath()[0]
    if(onBackground(origin)) return true
    if(!(origin instanceof Element) || !host.contains(origin)) return false
    // Interactive descendants keep their own wheel, touch and pointer input.
    for(let el = origin; el && el !== host; el = el.parentElement) {
      if(el.localName.includes("-") || el.hasAttribute("is")
        || el.matches("input,textarea,select,button,a,audio,video,[contenteditable]:not([contenteditable=false])")) return false
    }
    return true
  }
  const listeners = {
    pointerdown: event => {
      if(!viewport.active || event.pointerType === "touch" && event.isPrimary === false || !ownEvent(event)) return
      if(event.button === 1 || event.button === 0 && (viewport.hand || onBackground(event.composedPath()[0]))) viewport.startPan(event)
    },
    pointermove: event => viewport.movePan(event),
    pointerup: event => viewport.endPan(event),
    pointercancel: event => viewport.stopPan(event.pointerId),
    lostpointercapture: event => viewport.stopPan(event.pointerId),
    touchstart: event => {
      if(!viewport.active) return
      if(event.touches.length === 1 && onBackground(event.composedPath()[0])) event.preventDefault()
      viewport.startPinch(event, ownEvent(event))
    },
    touchmove: event => viewport.movePinch(event),
    touchend: event => viewport.endPinch(event),
    touchcancel: event => viewport.endPinch(event),
    wheel: event => { if(viewport.active && (ownEvent(event) || viewport.continuesWheelPan(event))) viewport.wheel(event) },
    keydown: event => {
      if(event.key === "Escape" && viewport.hand) {
        viewport.setHand(false)
        viewport.stopPan()
        viewport.stopWheelPan()
      }
    },
    focusin: event => {
      if(event.composedPath()[0] !== event.target) return
      if(event.target instanceof Element && event.target !== host && host.contains(event.target)) viewport.reveal(event.target.getBoundingClientRect())
    },
  }
  const controller = new AbortController()
  for(const [type, handler] of Object.entries(listeners)) doc.addEventListener(type, handler, {capture: true, passive: false, signal: controller.signal})
  view.addEventListener("blur", () => { viewport.stopPan(); viewport.endPinch(); viewport.stopWheelPan() }, {signal: controller.signal})
  const sheet = new CSSStyleSheet()
  sheet.replaceSync(`@media screen {
    html:has(> body > webwriter-canvas:state(ww-viewport-reading)) { overflow:clip !important; scrollbar-gutter:auto !important; background:white; }
    body:has(> webwriter-canvas:state(ww-viewport-reading)) { position:relative; margin:0 !important; padding:0 !important;
      inline-size:100vw !important; max-inline-size:none !important; block-size:100dvh !important; overflow:clip !important; }
    webwriter-canvas:state(ww-viewport-reading) { position:absolute !important; inset:0; inline-size:100% !important;
      block-size:100dvh !important; max-inline-size:none !important; }
    webwriter-canvas:state(ww-viewport-panning), webwriter-canvas:state(ww-viewport-panning) * {
      cursor:grabbing !important; user-select:none !important; -webkit-user-select:none !important;
    }
  }`)
  doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet]
  setState("ww-viewport-reading", true)
  // Fit again after the full-page reader stylesheet gave the canvas its actual box.
  if(!viewport.startView()) viewport.fit()
  viewport.revealFragment()
  const destroy = viewport.destroy
  viewport.destroy = () => {
    if(viewport.destroyed) return
    controller.abort()
    setState("ww-viewport-reading", false)
    setState("ww-viewport-panning", false)
    doc.adoptedStyleSheets = doc.adoptedStyleSheets.filter(item => item !== sheet)
    destroy()
  }
  return viewport
}

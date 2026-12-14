// Temporary print geometry stays in a constructed stylesheet outside the document state.
let sequence = 0;
const printStyles = `
body.ww-board { display: block; width: auto; min-width: 0; max-width: none; min-height: 0; margin: 0; padding: 0; background: none; }
body.ww-board > section.ww-board-group:not([is]) { display: contents; }
body.ww-board > section.ww-board-group:not([is]) > :not(section.ww-board-column:not([is])) { display: none; }
body.ww-board > section.ww-board-column:not([is]),
body.ww-board > section.ww-board-group:not([is]) > section.ww-board-column:not([is]) {
  width: 450px; inline-size: 450px; min-width: 0; max-width: none; max-inline-size: none; min-height: 0;
  margin: 0; padding: 0; border: 0; border-radius: 0; background: none; box-shadow: none;
  break-inside: avoid; break-after: page;
}
body.ww-board > section.ww-board-column:not([is]):last-child,
body.ww-board > section.ww-board-group:not([is]) > section.ww-board-column:not([is]):last-child { break-after: auto; }
body.ww-board > section.ww-board-column:not([is]) > :not(article.ww-board-card),
body.ww-board > section.ww-board-group:not([is]) > section.ww-board-column:not([is]) > :not(article.ww-board-card) { display: none; }
`;
export function observeBoardPrint(board: HTMLElement & { selectionStates: CustomStateSet }) {
    const root = board.ownerDocument, view = root.defaultView;
    if (!view) return () => {};
    const sheet = new CSSStyleSheet();
    const token = "ww-board-print-" + ++sequence;
    const clear = () => {
        board.selectionStates.delete(token);
        root.adoptedStyleSheets = root.adoptedStyleSheets.filter(item => item !== sheet);
    };
    const prepare = () => {
        clear();
        if (!board.isConnected || board.hidden) return;
        board.selectionStates.add(token);
        const rootSelector = `webwriter-board:state(${token})`;
        const scale = (width: number, height: number) => `min(calc(100vw / ${Math.max(1, width)}px), calc(100vh / ${Math.max(1, height)}px))`;
        const columns = [...board.querySelectorAll<HTMLElement>(":scope > section.ww-board-column:not([is]), :scope > section.ww-board-group:not([is]) > section.ww-board-column:not([is])")];
        if (!columns.length) return;
        sheet.replaceSync(printStyles.replaceAll("body.ww-board", rootSelector));
        root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
        const rules = columns.flatMap(column => {
          const rect = column.getBoundingClientRect()
          const parent = column.parentElement!
          const columnIndex = Array.from(parent.children).indexOf(column) + 1
          const selector = parent === board
            ? `${rootSelector} > section.ww-board-column:not([is]):nth-child(${columnIndex})`
            : `${rootSelector} > section.ww-board-group:not([is]):nth-child(${Array.from(board.children).indexOf(parent) + 1}) > section.ww-board-column:not([is]):nth-child(${columnIndex})`
          // Scale each intact card without reflowing its text at tiny zooms.
          // A page-sized column prevents fragmentation of very long columns.
          return [`${selector} { --ww-print-scale: ${scale(rect.width, Math.max(rect.height, column.scrollHeight))};
            position: relative; display: block; width: 100vw; inline-size: 100vw; height: calc(100vh - 1px); overflow: clip; }`,
            ...Array.from(column.children).flatMap((card, cardIndex) => {
              if(!card.matches("article.ww-board-card")) return []
              const bounds = card.getBoundingClientRect()
              return [`${selector} > :nth-child(${cardIndex + 1}) { position: absolute; margin: 0;
                left: calc(${bounds.left - rect.left}px * var(--ww-print-scale)); top: calc(${bounds.top - rect.top}px * var(--ww-print-scale));
                width: ${bounds.width}px; inline-size: ${bounds.width}px; height: ${bounds.height}px;
                transform: scale(var(--ww-print-scale)); transform-origin: 0 0; }`]
            })]
        })
        sheet.replaceSync(`@media print { ${rules.join("\n")} }`);
    };
    view.addEventListener("beforeprint", prepare);
    view.addEventListener("afterprint", clear);
    return () => {
        clear();
        view.removeEventListener("beforeprint", prepare);
        view.removeEventListener("afterprint", clear);
    };
}

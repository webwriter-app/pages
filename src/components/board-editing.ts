import type { MsgFn } from "@lit/localize";
import type { StructuralAction, StructuralContext, StructuralDrop, StructuralEditing, StructuralPermission, StructuralSelection } from "./structural-editing";

const groupSelector = "section.ww-board-group:not([is])";
const columnSelector = "section.ww-board-column:not([is])";
const cardSelector = "article.ww-board-card:not([is])";
const headingSelector = "h2:not([is])";

const isHtml = (node: Node | null): node is HTMLElement => node instanceof HTMLElement && node.namespaceURI === "http://www.w3.org/1999/xhtml";
const elementOf = (node: Node | null) => node instanceof Element ? node : node?.parentElement;
const plainWrapper = (element: Element, className = "") => Array.from(element.attributes).every(attribute =>
    attribute.name === "class" && attribute.value.trim() === className);
const emptyHeading = (node: Node) => isHtml(node) && node.matches(headingSelector) && plainWrapper(node)
    && Array.from(node.childNodes).every(child => child instanceof Text && !child.data.trim()
        || child instanceof HTMLBRElement && plainWrapper(child));
const prepareCard = (card: HTMLElement) => {
    if (Array.from(card.childNodes).some(node => node instanceof Element || node.nodeType === Node.TEXT_NODE && node.textContent?.trim())) {
        return card.firstElementChild as HTMLElement ?? card;
    }
    const paragraph = card.ownerDocument.createElement("p");
    card.append(paragraph);
    return paragraph;
};
function move(parent: Element, source: HTMLElement, before: Node | null) {
    const movable = parent as Element & { moveBefore?: (node: Node, child: Node | null) => void };
    if (movable.moveBefore && parent.isConnected && source.isConnected) movable.moveBefore(source, before);
    else parent.insertBefore(source, before);
}

export function boardEditing(host: HTMLElement, label: MsgFn): StructuralEditing {
    const doc = host.ownerDocument;
    const groups = () => Array.from(host.children).filter((node): node is HTMLElement => isHtml(node) && node.matches(groupSelector));
    const isGroup = (node: Node | null): node is HTMLElement => isHtml(node) && node.parentElement === host && node.matches(groupSelector);
    const isColumn = (node: Node | null): node is HTMLElement => isHtml(node)
        && (node.parentElement === host || isGroup(node.parentElement)) && node.matches(columnSelector);
    const isCard = (node: Node | null): node is HTMLElement => isHtml(node) && isColumn(node.parentElement) && node.matches(cardSelector);
    const columns = () => [...host.querySelectorAll<HTMLElement>(columnSelector)].filter(isColumn);
    const cards = (column: HTMLElement) => Array.from(column.children).filter(isCard);
    const columnOf = (node: Node | null) => {
        for (let element = elementOf(node); element && element !== host; element = element.parentElement) if (isColumn(element)) return element;
        return null;
    };
    const scope = (node: Node | null) => {
        for (let element = elementOf(node); element && element !== host; element = element.parentElement) {
            if (isCard(element) || isHtml(element) && element.matches(headingSelector)
                && (isColumn(element.parentElement) || isGroup(element.parentElement))) return element;
            if (isColumn(element) || isGroup(element)) break;
        }
        return null;
    };
    const createColumn = () => {
        const column = doc.createElement("section");
        column.className = "ww-board-column";
        column.append(doc.createElement("h2"));
        return column;
    };
    const createCard = (...content: Node[]) => {
        const card = doc.createElement("article");
        card.className = "ww-board-card";
        card.append(...content);
        prepareCard(card);
        return card;
    };
    const select = (element: HTMLElement, offset?: number): StructuralSelection => ({ element, offset });
    const first = (element: HTMLElement) => (element.firstElementChild as HTMLElement | null) ?? element;
    const firstTarget = () => {
        const peer = columns()[0] ?? groups()[0];
        return peer ? first(peer) : host;
    };
    const removeEmptyGroup = (group: HTMLElement | null, context: StructuralContext) => {
        if (isGroup(group) && context.allows("delete", group) && plainWrapper(group, "ww-board-group")
            && Array.from(group.childNodes).every(node => node instanceof Text && !node.data.trim() || emptyHeading(node))) group.remove();
    };
    const adjacentGroup = (column: HTMLElement, direction: "left" | "right") => {
        const owner = isGroup(column.parentElement) ? column.parentElement : column;
        const neighbor = direction === "left" ? owner.previousElementSibling : owner.nextElementSibling;
        return isGroup(neighbor) ? neighbor : null;
    };
    const actions = (context: StructuralContext): StructuralAction[] => {
        const result: StructuralAction[] = [];
        const add = (id: string, text: string, target: HTMLElement, permission: StructuralPermission, run: StructuralAction["run"],
            placement?: StructuralAction["placement"], shortText?: string, icon?: string) => {
            if (context.allows(permission, target)) result.push({ id, label: text, target, permission, placement, icon, text: shortText, run });
        };
        add("add-column", label("Add column"), host, "insert", () => {
            const column = createColumn();
            host.append(column);
            return select(first(column));
        }, "after", "+ " + label("Add column"));
        const allColumns = columns();
        for (const column of allColumns) {
            add("add-card", label("Add card"), column, "insert", () => {
                if (!isColumn(column)) return null;
                const card = createCard();
                column.append(card);
                return select(first(card));
            }, "after", "+ " + label("Add card"));
        }
        const target = context.target;
        const column = columnOf(target);
        const selectedScope = scope(target);
        const card = isCard(selectedScope) ? selectedScope : null;
        const group = isGroup(target) ? target : null;
        const selectedPart = isColumn(target) || isCard(target) || isGroup(target) ? target : card ?? column;
        if (selectedPart) {
            add("remove-part", label("Delete"), selectedPart, "delete", () => {
                if (!(isGroup(selectedPart) || isColumn(selectedPart) || isCard(selectedPart))) return null;
                const parent = selectedPart.parentElement!;
                const card = isCard(selectedPart);
                selectedPart.remove();
                removeEmptyGroup(parent, context);
                return select(card && isColumn(parent) ? first(parent) : firstTarget());
            }, "controls", undefined, "Delete");
        }
        if (column) {
            const parent = column.parentElement!;
            const owner = isGroup(parent) ? parent : column;
            if (context.allows("insert", host)) {
                add("group-new", label("Create group"), column, "move", () => {
                    if (!isColumn(column) || !host.contains(owner)) return null;
                    const group = doc.createElement("section");
                    group.className = "ww-board-group";
                    const heading = doc.createElement("h2");
                    group.append(heading);
                    owner.after(group);
                    move(group, column, null);
                    removeEmptyGroup(parent, context);
                    return select(heading);
                }, "controls", undefined, "Group");
                if (isGroup(parent)) add("group-none", label("Remove from group"), column, "move", () => {
                    if (!isColumn(column) || column.parentElement !== parent) return null;
                    move(host, column, parent.nextSibling);
                    removeEmptyGroup(parent, context);
                    return select(first(column));
                }, "toolbar");
            }
            for (const direction of ["left", "right"] as const) {
                const neighbor = adjacentGroup(column, direction);
                if (neighbor && context.allows("insert", neighbor)) {
                    add("group-" + direction, direction === "left" ? label("Join group to left") : label("Join group to right"), column, "move", () => {
                        if (adjacentGroup(column, direction) !== neighbor || column.parentElement !== parent) return null;
                        move(neighbor, column, direction === "right" ? Array.from(neighbor.children).find(isColumn) ?? null : null);
                        removeEmptyGroup(parent, context);
                        return select(first(column));
                    }, "toolbar");
                }
            }
        }
        if (card && column) {
            const peers = cards(column);
            const moveLabel = {
                up: label("Move card up"),
                down: label("Move card down"),
                left: label("Move card left"),
                right: label("Move card right"),
            };
            for (const direction of ["up", "down", "left", "right"] as const) {
                const sameColumn = direction === "up" || direction === "down";
                const neighbors = sameColumn ? peers : allColumns;
                const index = neighbors.indexOf(sameColumn ? card : column);
                const offset = direction === "up" || direction === "left" ? -1 : 1;
                const peer = neighbors[index + offset];
                const parent = sameColumn ? column : peer;
                if (peer && context.allows("insert", parent)) {
                    add("move-" + direction, moveLabel[direction], card, "move", () => {
                        if (!isCard(card) || !isColumn(parent) || !host.contains(peer)) return null;
                        move(parent, card, direction === "up" ? peer : direction === "down" ? peer.nextSibling : null);
                        return select(first(card));
                    }, "toolbar");
                }
            }
        }
        if (selectedScope && isGroup(selectedScope.parentElement)) {
            const group = selectedScope.parentElement;
            const groupColumn = [...group.children].find(isColumn);
            if (groupColumn) add("enter-heading", label("Edit column"), groupColumn, "select", () => select(first(groupColumn)));
        }
        const range = context.range;
        if (column && selectedScope && range && selectedScope.contains(range.startContainer)
            && selectedScope.contains(range.endContainer) && context.canEditRange(range)) {
            for (const asColumn of [false, true]) {
                const insertionParent = asColumn ? column.parentElement! : column;
                add(asColumn ? "split-column" : "split-card", asColumn ? label("Split column") : label("Split card"), insertionParent, "insert", () => {
                    if (!isColumn(column) || !selectedScope.contains(range.startContainer) || !selectedScope.contains(range.endContainer)) return null;
                    range.deleteContents();
                    range.setEnd(selectedScope, selectedScope.childNodes.length);
                    const trailing = range.extractContents();
                    const nextColumn = asColumn ? createColumn() : column;
                    let content;
                    if (selectedScope.matches(cardSelector)) {
                        prepareCard(selectedScope);
                        const nextCard = createCard(...trailing.childNodes);
                        if (asColumn) {
                            const pos = Array.from(column.childNodes).indexOf(selectedScope);
                            nextColumn.append(nextCard, ...Array.from(column.childNodes).slice(pos + 1));
                        } else selectedScope.after(nextCard);
                        content = first(nextCard);
                    } else if (asColumn) {
                        content = first(nextColumn);
                        content.append(trailing);
                        const pos = Array.from(column.childNodes).indexOf(selectedScope);
                        nextColumn.append(...Array.from(column.childNodes).slice(pos + 1));
                    } else {
                        content = doc.createElement("p");
                        content.append(trailing);
                        selectedScope.after(createCard(content));
                    }
                    if (asColumn) column.after(nextColumn);
                    return select(content);
                });
            }
            if (range.collapsed) {
                for (const asColumn of [false, true]) {
                    const source = asColumn ? column : card;
                    const peers = asColumn ? allColumns : cards(column);
                    if (!source || !plainWrapper(source, asColumn ? "ww-board-column" : "ww-board-card")) continue;
                    const previous = peers[peers.indexOf(source) - 1];
                    if (!previous || !context.allows("insert", previous)) continue;
                    add(asColumn ? "join-column" : "join-card", asColumn ? label("Join columns") : label("Join cards"), source, "delete", () => {
                        if (!host.contains(source) || !host.contains(previous)) return null;
                        const parent = source.parentElement;
                        const heading = asColumn ? source.querySelector(":scope > " + headingSelector) : null;
                        const offset = previous.childNodes.length;
                        const content = [...source.childNodes].filter(node => node !== heading || !emptyHeading(node));
                        previous.append(...content.map(node => node === heading ? createCard(node) : node));
                        source.remove();
                        removeEmptyGroup(parent, context);
                        return asColumn ? select(selectedScope.isConnected ? selectedScope : first(previous)) : select(previous, offset);
                    });
                }
            }
        }
        return result;
    };
    const drop = (source: HTMLElement, {x, y}: {x: number; y: number}, context: StructuralContext): StructuralDrop | null => {
        const bounds = host.getBoundingClientRect();
        if (x < bounds.left || x > bounds.right || y < bounds.top || y > bounds.bottom || !context.allows("move", source)) return null;
        const columnDrag = isColumn(source), groupDrag = isGroup(source);
        if (!columnDrag && !groupDrag && !isCard(source)) return null;
        const group = columnDrag ? groups().find(group => {
            const rect = group.getBoundingClientRect();
            return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
        }) : null;
        const parent = columnDrag || groupDrag ? group ?? host : columns().find(column => {
            const rect = column.getBoundingClientRect();
            return x >= rect.left && x <= rect.right && y >= rect.top;
        });
        if (!parent || !context.allows("insert", parent)) return null;
        const horizontal = columnDrag || groupDrag;
        const peers = (horizontal ? [...parent.children].filter(element => isColumn(element) || isGroup(element)) : cards(parent))
            .filter(element => element !== source);
        const next = peers.find(peer => {
            const rect = peer.getBoundingClientRect();
            return horizontal ? x < rect.left + rect.width / 2 : y < rect.top + rect.height / 2;
        });
        const last = peers.at(-1), before = next ?? (groupDrag ? last?.nextSibling ?? null : null);
        const edge = (next ?? last ?? parent).getBoundingClientRect();
        const rect = parent.getBoundingClientRect();
        const heading = parent.querySelector(":scope > " + headingSelector);
        const indicator = horizontal ? {
            left: next ? edge.left - 8 : last ? edge.right + 8 : edge.left + 16,
            top: edge.top, width: 3, height: Math.max(edge.height, 80),
        } : {
            left: rect.left + 16, top: next ? edge.top - 6 : last ? edge.bottom + 6 : (heading?.getBoundingClientRect().bottom ?? rect.top + 10) + 6,
            width: Math.max(rect.width - 32, 0), height: 3,
        };
        return { parent, before, indicator, run: () => {
            if (!host.contains(source) || !host.contains(parent) || before && before.parentNode !== parent
                || source === before || source.parentElement === parent && source.nextSibling === before) return false;
            const previousParent = source.parentElement;
            move(parent, source, before);
            if (columnDrag) removeEmptyGroup(previousParent, context);
            return true;
        } };
    };
    return {
        get label() { return label("Board actions"); },
        scope,
        presentation: element => {
            if (isGroup(element)) return { name: label("Group"), icon: "Group" };
            if (isColumn(element)) return { name: label("Column") + " " + (columns().indexOf(element) + 1), icon: "BoardColumn" };
            if (isCard(element)) return { name: label("Card") + " " + (cards(element.parentElement!).indexOf(element) + 1), icon: "BoardCard" };
            if (element.matches(headingSelector)) {
                if (isColumn(element.parentElement)) return { name: label("Column Heading"), icon: "Heading" };
                if (isGroup(element.parentElement)) return { name: label("Group Heading"), icon: "Heading" };
            }
            return null;
        },
        part: node => {
            if (isGroup(node)) return { element: node, label: label("group"), selectOnBackground: true };
            if (isColumn(node)) return { element: node, label: label("column") + " " + (columns().indexOf(node) + 1), resize: "inline", selectOnBackground: true };
            if (isCard(node)) return { element: node, label: label("card") + " " + (cards(node.parentElement!).indexOf(node) + 1), resize: "block" };
            return null;
        },
        allowsChildren(parent, nodes, complete) {
            if (parent !== host && !isGroup(parent) && !isColumn(parent)) return null;
            const validate = (kind: "root" | "group" | "column", children: readonly Node[], requireHeading: boolean) => {
                let heading = false;
                for (const child of children) {
                    if (child.nodeType === Node.COMMENT_NODE || child instanceof Text && !child.data.trim()
                        || child instanceof Element && child.matches("style, script, link, meta, template")) continue;
                    if (!isHtml(child)) return false;
                    if (kind !== "root" && !heading && child.matches(headingSelector)) { heading = true; continue; }
                    if (requireHeading && kind !== "root" && !heading) return false;
                    if (kind === "column" && child.matches(cardSelector)) continue;
                    if (kind !== "column" && child.matches(columnSelector) && validate("column", [...child.childNodes], true)) continue;
                    if (kind === "root" && child.matches(groupSelector) && validate("group", [...child.childNodes], true)) continue;
                    return false;
                }
                return !requireHeading || kind === "root" || heading;
            };
            return validate(parent === host ? "root" : isGroup(parent) ? "group" : "column", nodes, complete);
        },
        actions,
        inputAction: (event, context) => {
            if (event.isComposing || event.defaultPrevented) return null;
            const start = scope(context.target), range = context.range;
            const heading = start?.matches(headingSelector);
            if (event instanceof KeyboardEvent) {
                if ((event.key === "Delete" || event.key === "Backspace") && !event.altKey && !event.metaKey && !event.ctrlKey
                    && (isGroup(context.target) || isColumn(context.target) || isCard(context.target))) return "remove-part";
                if (event.key === "Enter" && (event.metaKey || event.ctrlKey) && !event.altKey) return event.shiftKey ? "split-column" : "split-card";
                if (event.key === "Backspace" && (event.metaKey || event.ctrlKey) && !event.altKey
                    && (event.shiftKey || start && context.atBoundary(start, "backward"))) return event.shiftKey ? "join-column" : "join-card";
                if (event.key !== "Enter") return null;
            } else {
                if (event.inputType.startsWith("delete")
                    && (!start || !range || start !== scope(range.endContainer)
                        || context.atBoundary(start, event.inputType.toLowerCase().includes("backward") ? "backward" : "forward"))) return "block";
                if (event.inputType !== "insertParagraph") return null;
            }
            return heading && start ? isGroup(start.parentElement) ? "enter-heading" : "add-card" : null;
        },
        drop,
    };
}

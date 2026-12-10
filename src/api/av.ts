/**
 * 思源数据库（属性视图 / Attribute View）操作层。
 *
 * 关键事实（已在 3.8.7 隔离内核实测）：
 * - 行 ID（itemID）≠ 绑定文档 ID；两者用 getAttributeViewItemIDsByBoundIDs 换算。
 * - 新库必须先插入 NodeAttributeView DOM，再用 createIfNotExist: true 物化。
 * - 分页读取必须用正整数 pageSize；rowCount 是过滤后的总行数。
 * - 写单元格后要重新 render 回读，不能把请求成功当成保存成功。
 */
import { assertId, flushTransaction, ID_PATTERN, kernelPost, newNodeId, querySql, type KernelDoc } from "./kernel";

function assertKeyId(value: string): void {
    // 字段 ID 是内核不透明标识；只要不是空串/控制字符就交给内核校验。
    if (!value || value.length > 100 || /[\s\u0000-\u001f]/.test(value)) throw new Error(`字段 ID 格式不正确：${value}`);
}
import type { AvFieldType, FieldSpec } from "../domain/fields";

export interface AvColumn {
    id: string;
    name: string;
    type: string;
    options?: Array<{ name: string; color?: string }>;
}

export interface AvValueOption {
    content: string;
    color?: string;
}

export interface AvValue {
    keyID: string;
    blockID?: string;
    type: string;
    block?: { id: string; content: string };
    text?: { content: string };
    phone?: { content: string };
    email?: { content: string };
    url?: { content: string };
    date?: { content: number; isNotEmpty: boolean; isNotTime?: boolean };
    mSelect?: AvValueOption[];
    checkbox?: { checked: boolean };
    relation?: { blockIDs?: string[] | null; contents?: AvValue[] | null };
}

export interface AvCell {
    value: AvValue;
    valueType?: string;
}

export interface AvRow {
    id: string;
    cells: AvCell[];
}

export interface AvRender {
    columns: AvColumn[];
    rows: AvRow[];
    rowCount?: number;
}

const PAGE_SIZE = 500;

/** 单页读取；query 由内核做视图内搜索，空串表示全部。 */
export async function renderPage(avId: string, dbBlockId: string, page = 1, pageSize = PAGE_SIZE, query = "", createIfNotExist = false): Promise<AvRender> {
    assertId(avId, "数据库 ID");
    assertId(dbBlockId, "数据库块 ID");
    if (!Number.isInteger(page) || page < 1) throw new Error("数据库页码必须为正整数");
    if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 500) throw new Error("数据库分页大小必须在 1–500 之间");
    const data = await kernelPost<{ view?: { columns?: AvColumn[]; rows?: AvRow[]; rowCount?: number } }>(
        "/api/av/renderAttributeView",
        { id: avId, blockID: dbBlockId, query, page, pageSize, createIfNotExist },
    );
    const view = data?.view;
    if (!view || !Array.isArray(view.columns) || !Array.isArray(view.rows)) throw new Error("数据库读取返回异常");
    return {
        columns: view.columns,
        rows: view.rows,
        rowCount: typeof view.rowCount === "number" ? view.rowCount : undefined,
    };
}

/** 分页读取全部行，按 row.id 去重。 */
export async function renderAll(avId: string, dbBlockId: string, query = ""): Promise<AvRender> {
    const seen = new Map<string, AvRow>();
    let columns: AvColumn[] = [];
    let rowCount: number | undefined;
    let page = 1;
    while (page <= 200) {
        const result = await renderPage(avId, dbBlockId, page, PAGE_SIZE, query, false);
        if (result.columns.length) columns = result.columns;
        if (result.rowCount !== undefined) rowCount = result.rowCount;
        for (const row of result.rows) seen.set(row.id, row);
        if (result.rows.length === 0) break;
        if (rowCount !== undefined && seen.size >= rowCount) break;
        if (rowCount === undefined && result.rows.length < PAGE_SIZE) break;
        page += 1;
    }
    return { columns, rows: [...seen.values()], rowCount: rowCount ?? seen.size };
}

/** 在宿主文档里插入数据库块并物化；返回 avId 与数据库块 ID。 */
export async function createDatabaseInDoc(hostDocId: string): Promise<{ avId: string; dbBlockId: string }> {
    assertId(hostDocId, "宿主文档 ID");
    const avId = newNodeId();
    const dom = `<div data-type="NodeAttributeView" data-av-id="${avId}" data-av-type="table"></div>`;
    const data = await kernelPost<Array<{ doOperations?: Array<{ id?: string }> }>>("/api/block/insertBlock", {
        dataType: "dom",
        parentID: hostDocId,
        data: dom,
    });
    const dbBlockId = data?.[0]?.doOperations?.[0]?.id;
    if (!dbBlockId || !ID_PATTERN.test(dbBlockId)) throw new Error("数据库块插入后未返回合法块 ID");
    await renderPage(avId, dbBlockId, 1, 50, "", true);
    return { avId, dbBlockId };
}

/** 新增字段。previousKeyID 传当前最后一列，保证顺序。 */
export async function addField(avId: string, spec: FieldSpec, displayName: string, previousKeyId: string, stableKeyId?: string): Promise<string> {
    assertId(avId, "数据库 ID");
    assertId(previousKeyId, "前一列 ID");
    const keyId = stableKeyId ?? newNodeId();
    assertKeyId(keyId);
    await kernelPost("/api/av/addAttributeViewKey", {
        avID: avId,
        keyID: keyId,
        keyName: displayName,
        keyType: spec.type as AvFieldType,
        keyIcon: "",
        previousKeyID: previousKeyId,
    });
    return keyId;
}

export async function removeField(avId: string, keyId: string): Promise<void> {
    assertId(avId, "数据库 ID");
    assertKeyId(keyId);
    await kernelPost("/api/av/removeAttributeViewKey", { avID: avId, keyID: keyId });
}

/** 把 relation 配置成自关联双向；内核会自动创建回链列。 */
export async function configureRelationTwoWay(avId: string, relationKeyId: string, sourceName: string, backName: string): Promise<string> {
    assertId(avId, "数据库 ID");
    assertId(relationKeyId, "关系字段 ID");
    const backKeyId = newNodeId();
    await kernelPost("/api/transactions", {
        reqId: Date.now(),
        transactions: [{
            doOperations: [{
                action: "updateAttrViewColRelation",
                avID: avId,
                keyID: relationKeyId,
                id: avId,
                isTwoWay: true,
                backRelationKeyID: backKeyId,
                name: backName,
                format: sourceName,
            }],
            undoOperations: [],
        }],
    });
    return backKeyId;
}

/** 批量把文档绑定为行；内核不返回 itemID，随后用 mapBoundDocIds 换算。 */
export async function bindRows(avId: string, dbBlockId: string, rows: Array<{ id: string; name: string }>): Promise<void> {
    assertId(avId, "数据库 ID");
    assertId(dbBlockId, "数据库块 ID");
    const unique = [...new Map(rows.map((row) => [row.id, row])).values()];
    for (let start = 0; start < unique.length; start += 50) {
        const chunk = unique.slice(start, start + 50);
        await kernelPost("/api/av/addAttributeViewBlocks", {
            avID: avId,
            blockID: dbBlockId,
            srcs: chunk.map((row) => ({ id: row.id, isDetached: false, content: row.name })),
        });
    }
}

export async function mapBoundDocIds(avId: string, docIds: string[]): Promise<Record<string, string>> {
    assertId(avId, "数据库 ID");
    const unique = [...new Set(docIds)];
    const result: Record<string, string> = {};
    for (let start = 0; start < unique.length; start += 50) {
        const chunk = unique.slice(start, start + 50);
        const part = await kernelPost<Record<string, string>>("/api/av/getAttributeViewItemIDsByBoundIDs", {
            avID: avId,
            blockIDs: chunk,
        });
        if (part && typeof part === "object") Object.assign(result, part);
    }
    return result;
}

export async function unbindRows(avId: string, itemIds: string[]): Promise<void> {
    assertId(avId, "数据库 ID");
    if (!itemIds.length) return;
    await kernelPost("/api/av/removeAttributeViewBlocks", { avID: avId, srcIDs: itemIds });
}

export type CellPayload =
    | { text: { content: string } }
    | { phone: { content: string } }
    | { email: { content: string } }
    | { url: { content: string } }
    | { date: { content: number; isNotEmpty: boolean; isNotTime: boolean } }
    | { mSelect: AvValueOption[] }
    | { checkbox: { checked: boolean } }
    | { relation: { blockIDs: string[] } };

export async function setCell(avId: string, keyId: string, itemId: string, value: CellPayload): Promise<void> {
    assertId(avId, "数据库 ID");
    assertKeyId(keyId);
    assertId(itemId, "行 ID");
    await kernelPost("/api/av/setAttributeViewBlockAttr", { avID: avId, keyID: keyId, itemID: itemId, value });
}

/** 找回宿主文档里的数据库块与 avId（初始化续建、设置页体检用）。 */
export async function findAvBlocksInDoc(docId: string): Promise<Array<{ dbBlockId: string; avId: string }>> {
    assertId(docId, "文档 ID");
    await flushTransaction();
    const rows = await querySql<Record<string, unknown>>(
        `SELECT id, markdown FROM blocks WHERE parent_id = '${docId}' AND type = 'av' ORDER BY id`,
    );
    const result: Array<{ dbBlockId: string; avId: string }> = [];
    for (const row of rows) {
        if (typeof row.id !== "string" || !ID_PATTERN.test(row.id)) continue;
        const markdown = typeof row.markdown === "string" ? row.markdown : "";
        const match = markdown.match(/data-av-id="(\d{14}-[0-9a-z]{7})"/);
        if (match) result.push({ dbBlockId: row.id, avId: match[1] });
    }
    return result;
}

/** 只读文档列表的辅助：确认某个文档是否还在某个笔记本里。 */
export async function docExists(docId: string, notebookId: string): Promise<boolean> {
    assertId(docId, "文档 ID");
    assertId(notebookId, "笔记本 ID");
    const rows = await querySql<Record<string, unknown>>(
        `SELECT id FROM blocks WHERE type = 'd' AND id = '${docId}' AND box = '${notebookId}' LIMIT 2`,
    );
    return rows.length === 1;
}

export type { KernelDoc };

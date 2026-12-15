import { recordDiagnostic } from "../services/diagnostics";
/**
 * 思源内核 HTTP 封装。
 * 所有请求集中在这里：统一检查 code、统一超时提示，避免 UI 直接拼端点。
 */
import { fetchPost } from "siyuan";

export const ID_PATTERN = /^\d{14}-[0-9a-z]{7}$/;

export class KernelError extends Error {
    readonly route: string;
    readonly code: number;
    constructor(route: string, code: number, message: string) {
        super(message || `内核请求失败（${route}，code=${code}）`);
        this.name = "KernelError";
        this.route = route;
        this.code = code;
    }
}

export function assertId(value: string, label = "ID"): void {
    if (!ID_PATTERN.test(value)) throw new Error(`${label}格式不正确：${value}`);
}

/** 生成思源节点 ID：yyyyMMddHHmmss-7 位 base36。 */
export function newNodeId(): string {
    const d = new Date();
    const pad = (n: number) => String(n).padStart(2, "0");
    const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}`;
    const alphabet = "0123456789abcdefghijklmnopqrstuvwxyz";
    const bytes = new Uint8Array(7);
    if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") crypto.getRandomValues(bytes);
    else for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
    let suffix = "";
    for (const byte of bytes) suffix += alphabet[byte % alphabet.length];
    return `${stamp}-${suffix}`;
}

const REQUEST_TIMEOUTS: Record<string, number> = {
    "/api/filetree/createDocWithMd": 120_000,
    "/api/notebook/createNotebook": 90_000,
    "/api/block/insertBlock": 90_000,
    "/api/block/appendBlock": 60_000,
    "/api/block/updateBlock": 60_000,
    "/api/block/getChildBlocks": 45_000,
    "/api/filetree/moveDocs": 180_000,
    "/api/av/renderAttributeView": 90_000,
    "/api/filetree/renameDocByID": 60_000,
};
const RETRYABLE_ROUTES = new Set([
    "/api/av/renderAttributeView",
    "/api/query/sql",
    "/api/block/getBlockKramdown",
    "/api/notebook/lsNotebooks",
    "/api/sqlite/flushTransaction",
]);

function wait(ms: number): Promise<void> {
    return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function requestOnce<T>(route: string, body: Record<string, unknown>, timeout: number): Promise<T> {
    return new Promise<T>((resolve, reject) => {
        let settled = false;
        const finish = (value: unknown) => {
            if (settled) return;
            settled = true;
            window.clearTimeout(timer);
            try {
                if (typeof value !== "object" || value === null) throw new Error(`内核响应异常（${route}）`);
                const record = value as { code?: unknown; msg?: unknown; data?: unknown };
                if (typeof record.code !== "number") throw new Error(`内核响应缺少 code（${route}）`);
                if (record.code !== 0) throw new KernelError(route, record.code, typeof record.msg === "string" ? record.msg : "");
                resolve(record.data as T);
            } catch (error) {
                reject(error);
            }
        };
        const fail = (value: unknown) => {
            if (settled) return;
            settled = true;
            window.clearTimeout(timer);
            reject(value instanceof Error ? value : new Error(String(value)));
        };
        // 内核忙碌、索引刷新或数据库字段较多时会明显变慢；20 秒对首次建库和大库读取都偏紧。
        const timer = window.setTimeout(() => fail(new Error(`内核请求超时（${route}，等待 ${Math.round(timeout / 1000)} 秒）`)), timeout);
        fetchPost(route, body, finish, undefined, fail);
    });
}

export async function kernelPost<T = unknown>(route: string, body: Record<string, unknown> = {}): Promise<T> {
    // siyuan 的 fetchPost 是回调式 API：不传 cb 时 resolve 值为 undefined。
    // 这里统一包成 Promise，并同时接住成功/失败回调。
    const timeout = REQUEST_TIMEOUTS[route] ?? 45_000;
    const attempts = RETRYABLE_ROUTES.has(route) ? 3 : 1;
    let lastError: unknown;
    for (let attempt = 0; attempt < attempts; attempt += 1) {
        const startedAt = performance.now();
        try {
            const result = await requestOnce<T>(route, body, timeout);
            const elapsed = Math.round(performance.now() - startedAt);
            if (elapsed >= 100) recordDiagnostic("api:timing", `${route}: ${elapsed}ms`);
            return result;
        } catch (error) {
            const elapsed = Math.round(performance.now() - startedAt);
            if (elapsed >= 100) recordDiagnostic("api:timing", `${route}: ${elapsed}ms (failed)`);
            lastError = error;
            if (error instanceof KernelError || attempt >= attempts - 1) break;
            // 只读接口在超时/网络抖动后重试是安全的；写接口绝不自动重试，避免重复建文档。
            await wait(800 + attempt * 1200);
        }
    }
    const message = lastError instanceof Error ? lastError.message : String(lastError);
    throw new Error(`无法连接思源内核：${message}`);
}

export interface KernelNotebook {
    id: string;
    name: string;
    closed?: boolean;
}

export interface KernelDoc {
    id: string;
    content: string;
    path: string;
    hpath?: string;
}

export async function listNotebooks(): Promise<KernelNotebook[]> {
    const data = await kernelPost<{ notebooks?: KernelNotebook[] }>("/api/notebook/lsNotebooks");
    return Array.isArray(data?.notebooks) ? data.notebooks : [];
}

export async function createNotebook(name: string): Promise<KernelNotebook> {
    const data = await kernelPost<{ notebook?: KernelNotebook }>("/api/notebook/createNotebook", { name });
    const notebook = data?.notebook;
    if (!notebook?.id) throw new Error("创建笔记本后未返回笔记本 ID");
    assertId(notebook.id, "笔记本 ID");
    return notebook;
}

export async function renameNotebook(notebookId: string, name: string): Promise<void> {
    assertId(notebookId, "笔记本 ID");
    const nextName = name.trim();
    if (!nextName) throw new Error("笔记本名称不能为空");
    await kernelPost("/api/notebook/renameNotebook", { notebook: notebookId, name: nextName });
}

export async function createDocWithMd(notebookId: string, hPath: string, markdown: string): Promise<string> {
    assertId(notebookId, "笔记本 ID");
    const id = await kernelPost<string>("/api/filetree/createDocWithMd", { notebook: notebookId, path: hPath, markdown });
    if (typeof id !== "string") throw new Error("创建文档后未返回文档 ID");
    assertId(id, "文档 ID");
    return id;
}

export async function renameDocById(docId: string, title: string): Promise<void> {
    assertId(docId, "文档 ID");
    await kernelPost("/api/filetree/renameDocByID", { id: docId, title });
    // 数据库主键单元格读取的是块索引；改名后立刻 render 可能还是旧标题。
    await flushTransaction();
}

export async function removeDocById(docId: string): Promise<void> {
    assertId(docId, "文档 ID");
    await kernelPost("/api/filetree/removeDocByID", { id: docId });
}

export async function getHPathById(docId: string): Promise<string> {
    assertId(docId, "文档 ID");
    const data = await kernelPost<string>("/api/filetree/getHPathByID", { id: docId });
    return typeof data === "string" ? data : "";
}

export async function moveDocs(fromPaths: string[], toNotebook: string, toPath: string): Promise<void> {
    assertId(toNotebook, "目标笔记本 ID");
    const paths = fromPaths.map((path) => path.trim()).filter(Boolean);
    if (!paths.length) return;
    await kernelPost("/api/filetree/moveDocs", { fromPaths: paths, toNotebook, toPath });
}

export async function flushTransaction(): Promise<void> {
    try {
        await kernelPost("/api/sqlite/flushTransaction");
    } catch {
        /* flush 只是尽量让索引最新；失败不阻断主流程 */
    }
}

export async function querySql<T = Record<string, unknown>>(stmt: string): Promise<T[]> {
    if (!/^\s*SELECT\b/i.test(stmt) || stmt.includes(";")) throw new Error("只允许执行单条 SELECT 查询");
    const data = await kernelPost<T[]>("/api/query/sql", { stmt });
    return Array.isArray(data) ? data : [];
}

export async function listDocsInNotebook(notebookId: string): Promise<KernelDoc[]> {
    assertId(notebookId, "笔记本 ID");
    await flushTransaction();
    const rows = await querySql<Record<string, unknown>>(
        `SELECT id, content, path, hpath FROM blocks WHERE type = 'd' AND box = '${notebookId}' ORDER BY id LIMIT 10000`,
    );
    return rows
        .filter((row) => typeof row.id === "string" && ID_PATTERN.test(row.id))
        .map((row) => ({
            id: String(row.id),
            content: typeof row.content === "string" ? row.content : "",
            path: typeof row.path === "string" ? row.path : "",
            hpath: typeof row.hpath === "string" ? row.hpath : "",
        }));
}

export async function findDocsByName(notebookId: string, name: string): Promise<KernelDoc[]> {
    // 姓名可能包含引号、分号等字符，不在 SQL 里拼值，改为读一次文档索引后过滤。
    const docs = await listDocsInNotebook(notebookId);
    const target = name.trim();
    return docs.filter((doc) => doc.content === target).slice(0, 20);
}

/** 用 Markdown 覆盖一个文档块；用于插件数据镜像到普通思源文档。 */
export async function updateDocMarkdown(docId: string, markdown: string): Promise<void> {
    assertId(docId, "文档 ID");
    await kernelPost("/api/block/updateBlock", { id: docId, dataType: "markdown", data: markdown });
}

export async function getDocKramdown(docId: string): Promise<string> {
    assertId(docId, "文档 ID");
    const data = await kernelPost<{ kramdown?: unknown }>("/api/block/getBlockKramdown", { id: docId });
    return typeof data?.kramdown === "string" ? data.kramdown : "";
}

export interface ChildBlockInfo {
    id: string;
    type: string;
    content?: string;
    markdown?: string;
    subType?: string;
}

/** 在文档末尾追加 Markdown，返回新插入的块 ID。 */
export async function appendBlock(parentId: string, markdown: string): Promise<string[]> {
    assertId(parentId, "父文档 ID");
    const data = await kernelPost<Array<{ doOperations?: Array<{ action?: string; id?: string; blockID?: string }> }>>(
        "/api/block/appendBlock",
        { parentID: parentId, dataType: "markdown", data: markdown },
    );
    const ids: string[] = [];
    for (const transaction of Array.isArray(data) ? data : []) {
        for (const operation of transaction?.doOperations ?? []) {
            const id = operation?.id || operation?.blockID;
            if (id && ID_PATTERN.test(id) && !ids.includes(id)) ids.push(id);
        }
    }
    return ids;
}

export async function getChildBlocks(id: string): Promise<ChildBlockInfo[]> {
    assertId(id, "文档 ID");
    const data = await kernelPost<Array<ChildBlockInfo | null>>("/api/block/getChildBlocks", { id });
    return (Array.isArray(data) ? data : []).filter((item): item is ChildBlockInfo => Boolean(item?.id));
}

export async function updateBlockMarkdown(id: string, markdown: string): Promise<void> {
    assertId(id, "块 ID");
    await kernelPost("/api/block/updateBlock", { id, dataType: "markdown", data: markdown });
}

export async function deleteBlockById(id: string): Promise<void> {
    assertId(id, "块 ID");
    await kernelPost("/api/block/deleteBlock", { id });
}

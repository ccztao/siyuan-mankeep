/** 工作区初始化与体检：笔记本、宿主文档、数据库、字段契约。 */
import type { Plugin } from "siyuan";
import type { ContactsSettings, FieldKey } from "../types";
import {
    createDocWithMd, createNotebook, findDocsByName, listDocsInNotebook, listNotebooks,
    type KernelNotebook,
} from "../api/kernel";
import {
    addField, configureRelationTwoWay, createDatabaseInDoc, findAvBlocksInDoc, removeField, renderPage,
    type AvColumn,
} from "../api/av";
import { FIELD_SPECS } from "../domain/fields";
import { loadSettings, saveSettings } from "./data";
import { recordDiagnostic } from "./diagnostics";

export const HOST_DOC_TITLE = "联系人总表";

export function storagePrefix(settings: Pick<ContactsSettings, "storageMode" | "parentPath">): string {
    return settings.storageMode === "subfolder" && settings.parentPath
        ? settings.parentPath.replace(/\/$/, "")
        : "";
}

export function storageDocPath(settings: Pick<ContactsSettings, "storageMode" | "parentPath">, title: string): string {
    const prefix = storagePrefix(settings);
    return `${prefix}/${title.replace(/^\//, "")}`;
}
export const DEFAULT_NOTEBOOK = "人脉";

export interface WorkspaceSnapshot {
    settings: ContactsSettings | null;
    notebooks: KernelNotebook[];
    hostDocFound: boolean;
}

export async function inspectWorkspace(plugin: Plugin): Promise<WorkspaceSnapshot> {
    const [settings, notebooks] = await Promise.all([loadSettings(plugin), listNotebooks()]);
    return { settings, notebooks, hostDocFound: Boolean(settings) };
}

async function ensureNotebook(name: string): Promise<KernelNotebook> {
    const notebooks = await listNotebooks();
    const existing = notebooks.find((notebook) => notebook.name === name);
    if (existing) return existing;
    return createNotebook(name);
}

async function ensureParentDoc(notebookId: string, parentPath: string): Promise<string> {
    const docs = await listDocsInNotebook(notebookId);
    const existing = docs.find((doc) => (doc.hpath ?? "") === parentPath);
    if (existing) return existing.id;
    return createDocWithMd(notebookId, parentPath, `# ${parentPath.split("/").filter(Boolean).pop() || "Mankeep"}\n\n> Mankeep 工作区父级文档。\n`);
}

async function ensureHostDoc(notebookId: string, settings?: ContactsSettings): Promise<string> {
    const docs = await listDocsInNotebook(notebookId);
    const prefix = settings ? storagePrefix(settings) : "";
    const existing = docs.find((doc) => doc.content === HOST_DOC_TITLE && (!prefix || (doc.hpath ?? "").startsWith(`${prefix}/`)));
    if (existing) return existing.id;
    return createDocWithMd(
        notebookId,
        settings ? storageDocPath(settings, HOST_DOC_TITLE) : `/${HOST_DOC_TITLE}`,
        `# ${HOST_DOC_TITLE}\n\n> 这个文档由「人脉」插件维护，里面内嵌了联系人数据库。\n>\n> 可以直接在思源里打开数据库查看和编辑，插件与它是同一份数据。\n`,
    );
}

interface SchemaResult {
    fieldMap: Record<FieldKey, string>;
    columns: AvColumn[];
    added: FieldKey[];
    relationReady: boolean;
}

/** 建/补字段。已有字段按 keyID 优先、列名+类型兜底，绝不重复建同名同类型列。 */
async function ensureSchema(avId: string, dbBlockId: string, existing?: Partial<Record<FieldKey, string>>): Promise<SchemaResult> {
    let render = await renderPage(avId, dbBlockId, 1, 50, "", true);
    let columns = render.columns;

    // 新建数据库自带一列“单选”占位。空库时删掉，避免用户看到一个无用列。
    if (render.rows.length === 0) {
        const defaults = columns.filter((column) => column.name === "单选" && column.type === "select");
        for (const column of defaults) await removeField(avId, column.id);
        if (defaults.length) {
            render = await renderPage(avId, dbBlockId, 1, 50, "", false);
            columns = render.columns;
        }
    }

    const fieldMap = {} as Record<FieldKey, string>;
    const added: FieldKey[] = [];
    let previousKeyId = columns[columns.length - 1]?.id ?? "";
    for (const spec of FIELD_SPECS) {
        const existingId = existing?.[spec.key];
        let column = existingId ? columns.find((item) => item.id === existingId) : undefined;
        if (!column) column = columns.find((item) => item.name === spec.name && item.type === spec.type);
        if (column) {
            fieldMap[spec.key] = column.id;
            continue;
        }
        if (!previousKeyId) throw new Error("数据库没有可用的主键列，无法新增字段");
        const keyId = await addField(avId, spec, spec.name, previousKeyId);
        fieldMap[spec.key] = keyId;
        added.push(spec.key);
        columns.push({ id: keyId, name: spec.name, type: spec.type });
        previousKeyId = keyId;
    }

    let relationReady = columns.some((column) => column.type === "relation" && column.name === "被相关人");
    if (!relationReady && fieldMap.related) {
        await configureRelationTwoWay(avId, fieldMap.related, "相关人", "被相关人");
        relationReady = true;
    }
    return { fieldMap, columns, added, relationReady };
}

export interface InitProgress {
    (message: string): void;
}

export async function initializeWorkspace(plugin: Plugin, notebookName = DEFAULT_NOTEBOOK, onProgress: InitProgress = () => {}, parentPath = ""): Promise<ContactsSettings> {
    const name = notebookName.trim() || DEFAULT_NOTEBOOK;
    let stepAt = performance.now();
    const lap = (label: string) => { recordDiagnostic("init:timing", `${label}: ${Math.round(performance.now() - stepAt)}ms`); stepAt = performance.now(); };
    onProgress("正在准备笔记本…");
    const notebook = await ensureNotebook(name);
    lap("notebook");
    if (parentPath) await ensureParentDoc(notebook.id, parentPath.replace(/\/$/, ""));
    onProgress("正在准备「联系人总表」…");
    const hostDocId = await ensureHostDoc(notebook.id, {
        storageMode: parentPath ? "subfolder" : "notebook",
        parentPath,
    } as ContactsSettings);
    lap("hostDoc");

    onProgress("正在准备数据库…");
    const existingBlocks = await findAvBlocksInDoc(hostDocId);
    let avId: string;
    let dbBlockId: string;
    if (existingBlocks.length) {
        avId = existingBlocks[0].avId;
        dbBlockId = existingBlocks[0].dbBlockId;
    } else {
        const created = await createDatabaseInDoc(hostDocId);
        avId = created.avId;
        dbBlockId = created.dbBlockId;
    }

    lap("database");
    onProgress("正在核对字段…");
    const schema = await ensureSchema(avId, dbBlockId);
    lap("schema");

    onProgress("正在保存设置…");
    const settings: ContactsSettings = {
        version: 1,
        notebookId: notebook.id,
        notebookName: notebook.name,
        hostDocId,
        dbBlockId,
        avId,
        fieldMap: schema.fieldMap,
        createdAt: new Date().toISOString(),
        staleDays: 60,
        birthdayWindowDays: 30,
        selfDocId: "",
        amapKey: "",
        mapDefaultRegion: "",
        storageMode: parentPath ? "subfolder" : "notebook",
        parentPath: parentPath ? parentPath.replace(/\/$/, "") : "",
        parentDocId: "",
    };
    await saveSettings(plugin, settings);
    onProgress("完成");
    return settings;
}

export interface WorkspaceHealth {
    ok: boolean;
    missing: FieldKey[];
    extra: string[];
    hostExists: boolean;
    message: string;
}

/** 轻量检查：宿主文档是否还在；用于启动时避免先访问已删除的 AV 数据库。 */
export async function workspaceAnchorExists(settings: ContactsSettings): Promise<boolean> {
    try {
        const notebooks = await listNotebooks();
        if (!notebooks.some((notebook) => notebook.id === settings.notebookId)) return false;
        const docs = await findDocsByName(settings.notebookId, HOST_DOC_TITLE);
        return docs.some((doc) => doc.id === settings.hostDocId);
    } catch {
        return false;
    }
}

export async function checkWorkspace(settings: ContactsSettings): Promise<WorkspaceHealth> {
    const missing: FieldKey[] = [];
    try {
        const render = await renderPage(settings.avId, settings.dbBlockId, 1, 50);
        const byId = new Map(render.columns.map((column) => [column.id, column]));
        for (const spec of FIELD_SPECS) {
            const id = settings.fieldMap[spec.key];
            const column = id ? byId.get(id) : undefined;
            if (!column || column.type !== spec.type) missing.push(spec.key);
        }
        const hostDocs = await findDocsByName(settings.notebookId, HOST_DOC_TITLE);
        const hostExists = hostDocs.some((doc) => doc.id === settings.hostDocId);
        return {
            ok: missing.length === 0 && hostExists,
            missing,
            extra: render.columns.filter((column) => column.type !== "block" && !Object.values(settings.fieldMap).includes(column.id)).map((column) => column.name),
            hostExists,
            message: missing.length ? `缺少 ${missing.length} 个字段` : hostExists ? "数据库与字段正常" : "宿主文档不在工作区",
        };
    } catch (error) {
        return {
            ok: false,
            missing: [],
            extra: [],
            hostExists: false,
            message: error instanceof Error ? error.message : String(error),
        };
    }
}

/** 补建缺失字段并写回设置；用于设置页“修复字段”。 */
export async function repairWorkspace(plugin: Plugin, settings: ContactsSettings): Promise<ContactsSettings> {
    const schema = await ensureSchema(settings.avId, settings.dbBlockId, settings.fieldMap);
    const next: ContactsSettings = { ...settings, fieldMap: schema.fieldMap };
    await saveSettings(plugin, next);
    return next;
}

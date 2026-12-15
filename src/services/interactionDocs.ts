/**
 * 把互动记录镜像到每个人物文档的「往来记录」小节。
 * 私有 JSON 仍是插件的数据源；人物文档里的内容是可读镜像。
 */
import type { Plugin } from "siyuan";
import { recordStoreRevision, withStoreSave } from "./storageQueue";
import { migrateStoreValue, StoreSchemaError } from "./storeSchema";
import type { Interaction } from "../types";
import { appendBlock, getChildBlocks, updateBlockMarkdown } from "../api/kernel";
import { kindLabel } from "./interactions";

const FILE = "interaction-docs.json";
const HEADING = "往来记录";

interface SectionRef {
    headingId?: string;
    listId?: string;
    contentHash?: string;
}

function contentHash(text: string): string {
    let hash = 2166136261;
    for (let i = 0; i < text.length; i += 1) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return (hash >>> 0).toString(36);
}

interface DocStore {
    version: 1;
    docs: Record<string, SectionRef>;
}

const EMPTY: DocStore = { version: 1, docs: {} };

function normalizeStore(raw: unknown): DocStore {
    let value = raw;
    if (typeof value === "string") {
        try { value = JSON.parse(value); } catch { value = null; }
    }
    const docsSource = value && typeof value === "object" ? (value as { docs?: unknown }).docs : null;
    const docs: Record<string, SectionRef> = {};
    if (docsSource && typeof docsSource === "object") {
        for (const [docId, ref] of Object.entries(docsSource as Record<string, unknown>)) {
            if (!ref || typeof ref !== "object") continue;
            const record = ref as Record<string, unknown>;
            const headingId = typeof record.headingId === "string" ? record.headingId : undefined;
            const listId = typeof record.listId === "string" ? record.listId : undefined;
            const contentHashValue = typeof record.contentHash === "string" ? record.contentHash : undefined;
            if (headingId || listId) docs[docId] = { headingId, listId, contentHash: contentHashValue };
        }
    }
    return { version: 1, docs };
}

async function loadStore(plugin: Plugin): Promise<DocStore> {
    try {
        const raw = await plugin.loadData(FILE);
        const migrated = migrateStoreValue("interactionDocs", raw, 1);
        return recordStoreRevision(normalizeStore(migrated), raw);
    } catch (error) {
        if (error instanceof StoreSchemaError) throw error;
        return { version: 1, docs: {} };
    }
}

async function saveStore(plugin: Plugin, store: DocStore): Promise<void> {
    await withStoreSave(plugin, FILE, store, () => plugin.saveData(FILE, store));
}

const KIND_ICON: Record<Interaction["kind"], string> = {
    meeting: "🤝",
    call: "📞",
    voice: "🎙️",
    video: "📹",
    message: "💬",
    gift: "🎁",
    other: "📌",
};

function cleanText(value: string): string {
    return value.replace(/\s+/g, " ").trim();
}

function listMarkdown(events: Interaction[]): string {
    if (!events.length) return "- 暂无记录";
    return events.map((event) => {
        const parts = [`- ${event.date} ${KIND_ICON[event.kind] ?? "📌"} ${kindLabel(event.kind)}`];
        if (event.note.trim()) parts.push(`：${cleanText(event.note)}`);
        if (event.location?.trim()) parts.push(`（地点：${cleanText(event.location)}）`);
        return parts.join("");
    }).join("\n");
}

function isListType(type: string): boolean {
    return type === "i" || type === "l" || type === "list";
}

async function findSection(docId: string): Promise<{ headingId?: string; listId?: string }> {
    const children = await getChildBlocks(docId);
    const headingIndex = children.findIndex((child) => {
        if (child.type !== "h" && child.type !== "heading") return false;
        return cleanText(child.content ?? child.markdown ?? "").includes(HEADING);
    });
    if (headingIndex < 0) return {};
    const headingId = children[headingIndex]?.id;
    const next = children[headingIndex + 1];
    return {
        headingId,
        listId: next && isListType(next.type) ? next.id : undefined,
    };
}

async function ensureSection(plugin: Plugin, docId: string, ref: SectionRef): Promise<SectionRef> {
    let headingId = ref.headingId;
    let listId = ref.listId;
    if (!headingId || !listId) {
        const found = await findSection(docId);
        headingId = headingId || found.headingId;
        listId = listId || found.listId;
    }
    if (!headingId) {
        const ids = await appendBlock(docId, `## ${HEADING}`);
        headingId = ids[0];
    }
    if (!listId) {
        const ids = await appendBlock(docId, "- 暂无记录");
        listId = ids[ids.length - 1];
    }
    return { headingId, listId };
}

export async function syncInteractionDoc(plugin: Plugin, docId: string, allEvents: Interaction[]): Promise<void> {
    if (!docId) return;
    const events = allEvents
        .filter((event) => event.docId === docId)
        .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt);
    const store = await loadStore(plugin);
    let ref = store.docs[docId] ?? {};
    const markdown = listMarkdown(events);
    const digest = contentHash(markdown);
    // 打开联系人/组织不应每次重写人物文档：内容未变时直接跳过内核写入。
    if (ref.listId && ref.contentHash === digest) return;
    try {
        if (ref.listId) {
            try {
                await updateBlockMarkdown(ref.listId, markdown);
                ref.contentHash = digest;
                store.docs[docId] = ref;
                await saveStore(plugin, store);
                return;
            } catch {
                // 块可能被用户删除；重新发现或创建。
                ref = { headingId: ref.headingId };
            }
        }
        ref = await ensureSection(plugin, docId, ref);
        if (!ref.listId) return;
        await updateBlockMarkdown(ref.listId, markdown);
        ref.contentHash = digest;
        store.docs[docId] = ref;
        await saveStore(plugin, store);
    } catch {
        // 镜像失败不能影响互动记录本身；下次编辑/打开时会再次尝试。
    }
}

export async function syncAllInteractionDocs(plugin: Plugin, allEvents: Interaction[]): Promise<number> {
    const docIds = [...new Set(allEvents.map((event) => event.docId))];
    let synced = 0;
    for (const docId of docIds) {
        await syncInteractionDoc(plugin, docId, allEvents);
        synced += 1;
    }
    return synced;
}

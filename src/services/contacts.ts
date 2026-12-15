/** 联系人服务：名册读取、建档（文档 + 数据库行）、更新、删除。 */
import type { Plugin } from "siyuan";
import type { Contact, ContactDraft, ContactsSettings } from "../types";
import {
    bindRows, mapBoundDocIds, renderAll, setCell, unbindRows,
} from "../api/av";
import {
    createDocWithMd, findDocsByName, flushTransaction, querySql, removeDocById, renameDocById, type KernelDoc,
} from "../api/kernel";
import { contactFromRow, contactToDraft, draftToCells, invertFieldMap, validateDraft } from "../domain/person";
import { titleError } from "../domain/format";
import { HOST_DOC_TITLE, storageDocPath, storagePrefix } from "./workspace";

function personMarkdown(): string {
    return "> 这是「人脉」插件创建的人物文档。结构化资料保存在「联系人总表」数据库里，下面可以自由记录。\n\n## 备注\n\n";
}

/** 读取全部联系人，并把单向 relation 补成双向视图（不依赖回链列是否配置成功）。 */
export async function loadContacts(settings: ContactsSettings): Promise<Contact[]> {
    const render = await renderAll(settings.avId, settings.dbBlockId);
    const keyToField = invertFieldMap(settings.fieldMap);
    const contacts = render.rows
        .map((row) => contactFromRow(row, keyToField))
        .filter((contact): contact is Contact => contact !== null);

    const incoming = new Map<string, Set<string>>();
    for (const contact of contacts) {
        for (const target of contact.relatedItemIds) {
            if (!incoming.has(target)) incoming.set(target, new Set());
            incoming.get(target)?.add(contact.itemId);
        }
    }
    for (const contact of contacts) {
        const extra = incoming.get(contact.itemId);
        if (extra?.size) contact.relatedItemIds = [...new Set([...contact.relatedItemIds, ...extra])];
    }

    // “最近更新”需要真实块时间；AV 渲染结果不一定带 updatedAt，补一次 SQL。
    const ids = [...new Set(contacts.flatMap((contact) => [contact.docId, contact.itemId]))]
        .filter((id) => /^\d{14}-[0-9a-z]{7}$/.test(id));
    if (ids.length) {
        try {
            const quoted = ids.map((id) => `'${id}'`).join(",");
            const rows = await querySql<{ id: string; updated: string }>(
                `SELECT id, updated FROM blocks WHERE id IN (${quoted})`,
            );
            const updated = new Map(rows.map((row) => [row.id, Number(row.updated)]));
            for (const contact of contacts) {
                const stamp = Math.max(
                    updated.get(contact.docId) ?? 0,
                    updated.get(contact.itemId) ?? 0,
                    contact.createdAt ?? 0,
                );
                if (stamp > 0) contact.updatedAt = stamp;
            }
        } catch {
            // 查询失败时用创建时间兜底，仍可保持“最近更新”与姓名排序不同。
        }
        for (const contact of contacts) {
            if (!contact.updatedAt && contact.createdAt) contact.updatedAt = contact.createdAt;
        }
    }

    return contacts.sort((a, b) => a.name.localeCompare(b.name, "zh-Hans-CN"));
}

export async function previewName(settings: ContactsSettings, name: string): Promise<KernelDoc[]> {
    if (!name.trim()) return [];
    const docs = await findDocsByName(settings.notebookId, name.trim());
    const prefix = storagePrefix(settings);
    return docs.filter((doc) => doc.content !== HOST_DOC_TITLE && (!prefix || (doc.hpath ?? "").startsWith(`${prefix}/`)));
}

async function writeCells(settings: ContactsSettings, itemId: string, draft: ContactDraft, previous?: Contact): Promise<string[]> {
    let cells = draftToCells(draft, settings.fieldMap);
    if (previous) {
        const before = new Map(draftToCells(contactToDraft(previous), settings.fieldMap).map((cell) => [cell.keyId, JSON.stringify(cell.value)]));
        cells = cells.filter((cell) => before.get(cell.keyId) !== JSON.stringify(cell.value));
    }
    const errors: string[] = [];
    // 每个单元格互相独立；并行发送可避免 NAS/远程网页端为每个字段承担一次串行 RTT。
    await Promise.all(cells.map(async (cell) => {
        try {
            await setCell(settings.avId, cell.keyId, itemId, cell.value);
        } catch (error) {
            errors.push(error instanceof Error ? error.message : String(error));
        }
    }));
    await flushTransaction();
    return errors;
}

export async function createContact(settings: ContactsSettings, draft: ContactDraft): Promise<Contact> {
    const errors = validateDraft(draft);
    if (errors.length) throw new Error(errors.join("；"));
    const name = draft.name.trim();
    const docId = await createDocWithMd(settings.notebookId, storageDocPath(settings, name), personMarkdown());
    let itemId: string;
    try {
        await bindRows(settings.avId, settings.dbBlockId, [{ id: docId, name }]);
        const mapping = await mapBoundDocIds(settings.avId, [docId]);
        itemId = mapping[docId];
        if (!itemId) throw new Error("文档已创建，但数据库行绑定后未找到行 ID");
    } catch (error) {
        try {
            await removeDocById(docId);
        } catch {
            /* 清理失败时保留文档，避免误删用户内容 */
        }
        throw error;
    }

    const writeErrors = await writeCells(settings, itemId, { ...draft, name });
    if (writeErrors.length) throw new Error(`联系人已创建，但部分资料未写入：${writeErrors[0]}`);

    const contacts = await loadContacts(settings);
    const created = contacts.find((contact) => contact.itemId === itemId);
    if (!created) throw new Error("联系人已创建，但重新读取名册时未找到该行");
    return created;
}

export async function updateContact(settings: ContactsSettings, contact: Contact, draft: ContactDraft): Promise<Contact> {
    const errors = validateDraft(draft);
    if (errors.length) throw new Error(errors.join("；"));
    const name = draft.name.trim();
    if (name !== contact.name) {
        const problem = titleError(name);
        if (problem) throw new Error(problem);
        await renameDocById(contact.docId, name);
    }
    const writeErrors = await writeCells(settings, contact.itemId, { ...draft, name }, contact);
    if (writeErrors.length) throw new Error(`部分资料未保存：${writeErrors[0]}`);
    let contacts = await loadContacts(settings);
    let updated = contacts.find((item) => item.itemId === contact.itemId);
    // 改名后数据库主键单元格偶尔要等一次索引刷新才回读新标题；短轮询几次，避免界面回退旧名。
    for (let attempt = 0; attempt < 4 && updated && updated.name !== name; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 120));
        contacts = await loadContacts(settings);
        updated = contacts.find((item) => item.itemId === contact.itemId);
    }
    if (!updated) throw new Error("资料已保存，但重新读取名册时未找到该联系人");
    return updated.name === name ? updated : { ...updated, name };
}

export async function deleteContact(settings: ContactsSettings, contact: Contact, deleteDocument = false): Promise<void> {
    // 先清掉其他人指向该行的 relation，避免数据库里留下悬空 itemID。
    try {
        const all = await loadContacts(settings);
        for (const other of all) {
            if (other.itemId === contact.itemId || !other.relatedItemIds.includes(contact.itemId)) continue;
            const remaining = other.relatedItemIds.filter((id) => id !== contact.itemId);
            await setCell(settings.avId, settings.fieldMap.related, other.itemId, { relation: { blockIDs: remaining } });
        }
    } catch {
        /* 关系清理失败不阻断删除；名册层会过滤不可达关系 */
    }
    await unbindRows(settings.avId, [contact.itemId]);
    if (deleteDocument) {
        await removeDocById(contact.docId);
    }
}

/** 批量导入用：不做完整刷新，返回新建的 docId/itemId。 */
export async function createContactRows(settings: ContactsSettings, drafts: ContactDraft[]): Promise<Array<{ draft: ContactDraft; docId: string; itemId: string }>> {
    const created: Array<{ draft: ContactDraft; docId: string; itemId: string }> = [];
    for (const draft of drafts) {
        const contact = await createContact(settings, draft);
        created.push({ draft, docId: contact.docId, itemId: contact.itemId });
    }
    return created;
}

/** 关系选择器用：itemID → 联系人。 */
export function contactByItemId(contacts: Contact[]): Map<string, Contact> {
    return new Map(contacts.map((contact) => [contact.itemId, contact]));
}

export function relatedContacts(contact: Contact, contacts: Contact[]): Contact[] {
    const byItem = contactByItemId(contacts);
    return contact.relatedItemIds
        .map((itemId) => byItem.get(itemId))
        .filter((item): item is Contact => Boolean(item));
}


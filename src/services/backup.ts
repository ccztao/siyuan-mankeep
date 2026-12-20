/** 把插件私有数据镜像到普通思源文档，卸载插件不会删除这份备份。 */
import type { AnniversaryStore, ContactsSettings, InteractionStore, LedgerStore, MembershipStore, OrganizationStore } from "../types";
import { createDocWithMd, findDocsByName, getDocKramdown, updateDocMarkdown } from "../api/kernel";
import { storageDocPath, storagePrefix } from "./workspace";
import { normalizeInteractionStore } from "./data";
import { normalizeMembershipStore, normalizeOrganizationStore } from "./organizations";
import { normalizeAnniversaryStore } from "./anniversaries";
import { normalizeLedgerStore } from "./ledger";
import { normalizeHomeGeo, type HomeGeoStore } from "./homeGeo";
import { kindLabel } from "./interactions";

export const BACKUP_DOC_TITLE = "人脉数据备份";

export interface BackupPayload {
    version: 1;
    savedAt: string;
    settings: ContactsSettings;
    interactions: InteractionStore;
    organizations: OrganizationStore;
    memberships: MembershipStore;
    anniversaries: AnniversaryStore;
    ledger: LedgerStore;
    homeGeo: HomeGeoStore;
}

function backupMarkdown(payload: BackupPayload): string {
    return [
        `# ${BACKUP_DOC_TITLE}`,
        "",
        "> 这份文档由「人脉」插件自动维护，保存互动记录、组织档案和组织经历。",
        "> 删除插件或插件私有数据后，这份文档仍会留在思源里，可在「设置 → 数据出口」恢复。",
        "",
        "```json",
        JSON.stringify(payload, null, 2),
        "```",
        "",
    ].join("\n");
}

export function isBackupPayloadShape(value: unknown): value is BackupPayload {
    if (!value || typeof value !== "object") return false;
    const record = value as Record<string, unknown>;
    return Boolean(record.settings && typeof record.settings === "object" && !Array.isArray(record.settings));
}

export function backupSummary(payload: BackupPayload): string {
    return `${payload.interactions.events.length} 条互动 · ${payload.organizations.organizations.length} 个组织 · ${payload.memberships.memberships.length} 段经历 · ${payload.anniversaries.anniversaries.length} 个纪念日 · ${payload.ledger.entries.length} 条账单`;
}

function diffEntries<T extends { id: string }>(current: T[], next: T[]): string {
    const before = new Map(current.map((item) => [item.id, JSON.stringify(item)]));
    const after = new Map(next.map((item) => [item.id, JSON.stringify(item)]));
    let added = 0, changed = 0, removed = 0;
    for (const [id, value] of after) {
        if (!before.has(id)) added += 1;
        else if (before.get(id) !== value) changed += 1;
    }
    for (const id of before.keys()) if (!after.has(id)) removed += 1;
    return `+${added} ~${changed} -${removed}`;
}

const FIELD_LABELS: Record<string, string> = {
    name: "名称", shortName: "简称", kind: "类型", address: "地址", note: "备注", addressDetail: "详细地址",
    mapAddress: "地图地址", mapLng: "经度", mapLat: "纬度", logo: "Logo", foundedAt: "成立时间",
    registeredAddress: "注册地址", legalRepresentative: "法定代表人", website: "官网", registeredCapital: "注册资本",
    paidInCapital: "实缴资本", departments: "部门", createdAt: "创建时间", updatedAt: "更新时间",
    orgId: "组织", personDocId: "联系人", role: "院系 / 部门", position: "职位 / 学历",
    startDate: "开始日期", endDate: "结束日期", status: "状态",
    docId: "关联文档", date: "日期", location: "地点", content: "内容", amount: "金额",
    occurredAt: "发生日期", dueAt: "到期日期", settled: "已结清", title: "标题",
};

function fieldLabel(key: string): string { return FIELD_LABELS[key] ?? key; }

function diffDetailsFor<T extends { id: string }>(current: T[], next: T[], label: (item: T) => string): string[] {
    const before = new Map(current.map((item) => [item.id, item]));
    const after = new Map(next.map((item) => [item.id, item]));
    const lines: string[] = [];
    for (const [id, item] of after) {
        const old = before.get(id);
        if (!old) { lines.push(`新增「${label(item)}」`); continue; }
        const a = old as unknown as Record<string, unknown>;
        const b = item as unknown as Record<string, unknown>;
        const fields = Object.keys(b).filter((key) => JSON.stringify(a[key]) !== JSON.stringify(b[key]));
        if (fields.length) lines.push(`变更「${label(item)}」：${fields.map(fieldLabel).join("、")}`);
    }
    for (const [id, item] of before) if (!after.has(id)) lines.push(`删除「${label(item)}」`);
    return lines;
}

/** 列出备份将新增、修改或删除的记录及变更字段；用于恢复确认。 */
export function backupDiffDetails(current: BackupPayload, next: BackupPayload, peopleNames: Record<string, string> = {}): string[] {
    const orgNames = new Map([...current.organizations.organizations, ...next.organizations.organizations].map((org) => [org.id, org.name]));
    const personName = (docId: string) => peopleNames[docId] || docId;
    return [
        ...diffDetailsFor(current.organizations.organizations, next.organizations.organizations, (item) => item.name),
        ...diffDetailsFor(current.memberships.memberships, next.memberships.memberships, (item) => `${personName(item.personDocId)} → ${orgNames.get(item.orgId) ?? item.orgId}`),
        ...diffDetailsFor(current.interactions.events, next.interactions.events, (item) => `${personName(item.docId)} · ${item.date} · ${kindLabel(item.kind)}`),
        ...diffDetailsFor(current.anniversaries.anniversaries, next.anniversaries.anniversaries, (item) => `${personName(item.personDocId)} · ${item.title}`),
        ...diffDetailsFor(current.ledger.entries, next.ledger.entries, (item) => `${personName(item.personDocId)} · ${item.content}`),
    ];
}

/** 返回恢复前后的记录数量，以及按 id 比较的新增/变更/删除数。 */
export function backupDiffSummary(current: BackupPayload, next: BackupPayload): string {
    return [
        `互动 ${diffEntries(current.interactions.events, next.interactions.events)}`,
        `组织 ${diffEntries(current.organizations.organizations, next.organizations.organizations)}`,
        `经历 ${diffEntries(current.memberships.memberships, next.memberships.memberships)}`,
        `纪念日 ${diffEntries(current.anniversaries.anniversaries, next.anniversaries.anniversaries)}`,
        `账单 ${diffEntries(current.ledger.entries, next.ledger.entries)}`,
    ].join(" · ");
}

export function parseBackup(text: string): BackupPayload | null {
    const match = text.match(/```json\s*([\s\S]*?)```/i) ?? text.match(/```\s*([\s\S]*?)```/);
    if (!match) return null;
    try {
        const raw = JSON.parse(match[1]) as Partial<BackupPayload>;
        if (!raw || typeof raw !== "object") return null;
        const payload: BackupPayload = {
            version: 1,
            savedAt: typeof raw.savedAt === "string" ? raw.savedAt : "",
            settings: raw.settings as ContactsSettings,
            interactions: normalizeInteractionStore(raw.interactions),
            organizations: normalizeOrganizationStore(raw.organizations),
            memberships: normalizeMembershipStore(raw.memberships),
            anniversaries: normalizeAnniversaryStore(raw.anniversaries),
            ledger: normalizeLedgerStore(raw.ledger),
            homeGeo: normalizeHomeGeo(raw.homeGeo),
        };
        return isBackupPayloadShape(payload) ? payload : null;
    } catch {
        return null;
    }
}

async function findBackupDoc(settings: ContactsSettings) {
    const prefix = storagePrefix(settings);
    const docs = await findDocsByName(settings.notebookId, BACKUP_DOC_TITLE);
    return docs.find((doc) => !prefix || (doc.hpath ?? "").startsWith(`${prefix}/`)) ?? null;
}

/** 只创建尚不存在的备份文档；已有备份时绝不覆盖。用于首次启动。 */
export async function ensureBackup(settings: ContactsSettings, payload: BackupPayload): Promise<boolean> {
    const existing = await findBackupDoc(settings);
    if (existing) return false;
    await createDocWithMd(settings.notebookId, storageDocPath(settings, BACKUP_DOC_TITLE), backupMarkdown(payload));
    return true;
}

export async function writeBackup(settings: ContactsSettings, payload: BackupPayload): Promise<void> {
    const body = backupMarkdown(payload);
    const existing = await findBackupDoc(settings);
    if (existing) {
        await updateDocMarkdown(existing.id, body);
    } else {
        await createDocWithMd(settings.notebookId, storageDocPath(settings, BACKUP_DOC_TITLE), body);
    }
}

export async function readBackup(settings: ContactsSettings): Promise<BackupPayload | null> {
    const doc = await findBackupDoc(settings);
    if (!doc) return null;
    return parseBackup(await getDocKramdown(doc.id));
}

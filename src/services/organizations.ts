/** 组织档案、组织经历（成员关系）与联系人主组织同步。
 *
 * 组织档案、logo、状态和日期存在插件 JSON；联系人数据库的「单位」列只保存
 * 当前主组织名称，方便在原生数据库里直接看到归属。组织经历才是完整的多组织历史。
 */
import type { Plugin } from "siyuan";
import { recordStoreRevision, withStoreSave } from "./storageQueue";
import { migrateStoreValue, StoreSchemaError } from "./storeSchema";
import type {
    Contact, ContactsSettings, MembershipStore, OrgKind, OrgMembership, OrgMembershipStatus,
    Organization, OrganizationInput, OrganizationStore,
} from "../types";
import { setCell } from "../api/av";
import { flushTransaction, newNodeId } from "../api/kernel";
import { parseDateString } from "../domain/format";

export const ORGANIZATIONS_FILE = "organizations.json";
export const ORGANIZATION_LOGOS_FILE = "organization-logos.json";
export const MEMBERSHIPS_FILE = "memberships.json";

export const ORG_KINDS: Array<{ value: OrgKind; label: string }> = [
    { value: "company", label: "单位 / 企业" },
    { value: "school", label: "学校" },
    { value: "government", label: "政府" },
    { value: "group", label: "团体" },
    { value: "other", label: "其他" },
];

export function orgKindLabel(kind: OrgKind): string {
    return ORG_KINDS.find((item) => item.value === kind)?.label ?? "其他";
}

export function isActiveStatus(status: OrgMembershipStatus): boolean {
    return status === "current" || status === "employed";
}

export function orgStatusLabel(kind: OrgKind, status: OrgMembershipStatus): string {
    if (kind === "school") {
        if (status === "employed") return "在职";
        if (status === "left") return "离职";
        return status === "current" ? "在读" : "毕业";
    }
    if (kind === "group") return isActiveStatus(status) ? "在团" : "退出";
    return isActiveStatus(status) ? "在职" : "离职";
}

export function orgStatusOptions(kind: OrgKind): Array<{ value: OrgMembershipStatus; label: string }> {
    if (kind === "school") {
        return [
            { value: "current", label: "在读" },
            { value: "employed", label: "在职（教职工）" },
            { value: "former", label: "毕业" },
            { value: "left", label: "离职（曾任职）" },
        ];
    }
    if (kind === "group") {
        return [
            { value: "current", label: "在团" },
            { value: "former", label: "退出" },
        ];
    }
    return [
        { value: "current", label: "在职" },
        { value: "former", label: "离职" },
    ];
}

export function normalizeOrgKind(value: unknown): OrgKind {
    return value === "company" || value === "school" || value === "government" || value === "group" ? value : "other";
}

export function normalizeOrgStatus(value: unknown): OrgMembershipStatus {
    if (value === "former" || value === "employed" || value === "left") return value;
    return "current";
}

/* ------------------------------- 组织档案 ------------------------------- */

export function normalizeOrganizationStore(raw: unknown): OrganizationStore {
    let value = raw;
    if (typeof value === "string") {
        try { value = JSON.parse(value); } catch { value = null; }
    }
    const list = value && typeof value === "object" && Array.isArray((value as { organizations?: unknown }).organizations)
        ? (value as { organizations: unknown[] }).organizations
        : [];
    const seen = new Set<string>();
    const organizations: Organization[] = [];
    for (const entry of list) {
        if (!entry || typeof entry !== "object") continue;
        const record = entry as Record<string, unknown>;
        const name = typeof record.name === "string" ? record.name.trim() : "";
        if (!name || seen.has(name)) continue;
        seen.add(name);
        organizations.push({
            id: typeof record.id === "string" && record.id ? record.id : `org-${newNodeId()}`,
            name,
            shortName: typeof record.shortName === "string" ? record.shortName.trim() : "",
            kind: normalizeOrgKind(record.kind),
            address: typeof record.address === "string" ? record.address.trim() : "",
            mapLng: typeof record.mapLng === "number" && Number.isFinite(record.mapLng) ? record.mapLng : undefined,
            mapLat: typeof record.mapLat === "number" && Number.isFinite(record.mapLat) ? record.mapLat : undefined,
            mapAddress: typeof record.mapAddress === "string" ? record.mapAddress.trim() : "",
            note: typeof record.note === "string" ? record.note : "",
            logo: typeof record.logo === "string" ? record.logo : "",
            foundedAt: typeof record.foundedAt === "string" ? record.foundedAt.trim() : "",
            registeredAddress: typeof record.registeredAddress === "string" ? record.registeredAddress.trim() : "",
            legalRepresentative: typeof record.legalRepresentative === "string" ? record.legalRepresentative.trim() : "",
            website: typeof record.website === "string" ? record.website.trim() : "",
            registeredCapital: typeof record.registeredCapital === "string" ? record.registeredCapital.trim() : "",
            paidInCapital: typeof record.paidInCapital === "string" ? record.paidInCapital.trim() : "",
            departments: Array.isArray(record.departments) ? [...new Set(record.departments.filter((item): item is string => typeof item === "string").map((item) => item.trim()).filter(Boolean))] : [],
            createdAt: typeof record.createdAt === "number" ? record.createdAt : Date.now(),
        });
    }
    return { version: 1, organizations };
}

export async function loadOrganizationStore(plugin: Plugin): Promise<OrganizationStore> {
    try {
        const raw = await plugin.loadData(ORGANIZATIONS_FILE);
        const migrated = migrateStoreValue("organizations", raw, 1);
        const store = recordStoreRevision(normalizeOrganizationStore(migrated), raw);
        if (store.organizations.some((org) => org.logo)) {
            // 旧版将 base64 Logo 内联在档案中；首次读取时迁移到独立的 Logo 文件，后续启动只读小档案。
            try { await saveOrganizationStore(plugin, store); } catch { /* 迁移失败不阻塞读取 */ }
        }
        return store;
    } catch (error) {
        if (error instanceof StoreSchemaError) throw error;
        return { version: 1, organizations: [] };
    }
}

export async function loadOrganizationLogos(plugin: Plugin): Promise<Record<string, string>> {
    try {
        const raw = await plugin.loadData(ORGANIZATION_LOGOS_FILE);
        const logos = raw && typeof raw === "object" ? (raw as { logos?: unknown }).logos : null;
        if (!logos || typeof logos !== "object") return {};
        return Object.fromEntries(Object.entries(logos as Record<string, unknown>).filter(([, value]) => typeof value === "string") as Array<[string, string]>);
    } catch {
        return {};
    }
}

export async function saveOrganizationStore(plugin: Plugin, store: OrganizationStore): Promise<void> {
    const logos: Record<string, string> = {};
    for (const org of store.organizations) if (org.logo) logos[org.id] = org.logo;
    const metadata: OrganizationStore = {
        version: 1,
        organizations: store.organizations.map((org) => ({ ...org, logo: "" })),
    };
    await withStoreSave(plugin, ORGANIZATIONS_FILE, store, async () => {
        await plugin.saveData(ORGANIZATION_LOGOS_FILE, { version: 1, logos });
        const result = await plugin.saveData(ORGANIZATIONS_FILE, metadata);
        if (result && typeof result === "object" && "code" in result && (result as { code: number }).code !== 0) {
            throw new Error("组织档案保存失败");
        }
    });
}

function guessKind(name: string): OrgKind {
    if (/大学|学院|学校|中学|小学|高中|幼儿园/.test(name)) return "school";
    if (/公司|集团|科技|有限|工作室|事务所|银行|医院/.test(name)) return "company";
    if (/政府|人民政府|管理局|财政局|公安局|教育局|卫健委|法院|检察院|办公厅/.test(name)) return "government";
    if (/协会|社团|俱乐部|团队|委员会|组织/.test(name)) return "group";
    return "other";
}

/** 把联系人里出现过、但尚未登记的组织名补成组织档案；返回完整列表。 */
export async function syncOrganizations(plugin: Plugin, contacts: Contact[], preloaded?: OrganizationStore): Promise<Organization[]> {
    const store = preloaded ?? await loadOrganizationStore(plugin);
    const names = new Set(store.organizations.map((org) => org.name));
    let changed = false;
    for (const contact of contacts) {
        const name = contact.org.trim();
        if (!name || names.has(name)) continue;
        names.add(name);
        store.organizations.push({
            id: `org-${newNodeId()}`,
            name,
            shortName: "",
            kind: guessKind(name),
            address: "",
            mapLng: undefined,
            mapLat: undefined,
            mapAddress: "",
            note: "",
            logo: "",
            foundedAt: "",
            registeredAddress: "",
            legalRepresentative: "",
            website: "",
            registeredCapital: "",
            paidInCapital: "",
            departments: [],
            createdAt: Date.now(),
        });
        changed = true;
    }
    if (changed) await saveOrganizationStore(plugin, store);
    return [...store.organizations].sort((a, b) => a.name.localeCompare(b.name, "zh-Hans-CN"));
}

export async function createOrganization(plugin: Plugin, patch: OrganizationInput): Promise<Organization> {
    const clean = patch.name.trim();
    if (!clean) throw new Error("组织名称不能为空");
    if (clean.length > 80) throw new Error("组织名称不能超过 80 个字符");
    const store = await loadOrganizationStore(plugin);
    if (store.organizations.some((org) => org.name === clean)) throw new Error(`组织「${clean}」已存在`);
    const organization: Organization = {
        id: `org-${newNodeId()}`,
        name: clean,
        shortName: patch.shortName.trim(),
        kind: patch.kind,
        address: patch.address.trim(),
        mapLng: typeof patch.mapLng === "number" && Number.isFinite(patch.mapLng) ? patch.mapLng : undefined,
        mapLat: typeof patch.mapLat === "number" && Number.isFinite(patch.mapLat) ? patch.mapLat : undefined,
        mapAddress: patch.mapAddress?.trim() ?? "",
        note: patch.note.trim(),
        logo: patch.logo,
        foundedAt: patch.foundedAt.trim(),
        registeredAddress: patch.registeredAddress.trim(),
        legalRepresentative: patch.legalRepresentative.trim(),
        website: patch.website.trim(),
        registeredCapital: patch.registeredCapital.trim(),
        paidInCapital: patch.paidInCapital.trim(),
        departments: [...new Set(patch.departments.map((item) => item.trim()).filter(Boolean))],
        createdAt: Date.now(),
    };
    store.organizations.push(organization);
    await saveOrganizationStore(plugin, store);
    return organization;
}

export async function updateOrganizationMeta(
    plugin: Plugin,
    id: string,
    patch: OrganizationInput,
): Promise<Organization> {
    const clean = patch.name.trim();
    if (!clean) throw new Error("组织名称不能为空");
    if (clean.length > 80) throw new Error("组织名称不能超过 80 个字符");
    const store = await loadOrganizationStore(plugin);
    const target = store.organizations.find((org) => org.id === id);
    if (!target) throw new Error("组织不存在，可能已在其他窗口删除");
    if (store.organizations.some((org) => org.id !== id && org.name === clean)) throw new Error(`组织「${clean}」已存在`);
    target.name = clean;
    target.shortName = patch.shortName.trim();
    target.kind = patch.kind;
    target.address = patch.address.trim();
    // 地址修改时保留坐标；只有用户点击「清除坐标」才显式清除。
    if (patch.mapLng === undefined || patch.mapLat === undefined || !Number.isFinite(patch.mapLng) || !Number.isFinite(patch.mapLat)) {
        target.mapLng = undefined;
        target.mapLat = undefined;
        target.mapAddress = "";
    } else {
        target.mapLng = patch.mapLng;
        target.mapLat = patch.mapLat;
        if (typeof patch.mapAddress === "string") target.mapAddress = patch.mapAddress.trim();
    }
    target.note = patch.note.trim();
    target.logo = typeof patch.logo === "string" ? patch.logo : target.logo;
    target.foundedAt = patch.foundedAt.trim();
    target.registeredAddress = patch.registeredAddress.trim();
    target.legalRepresentative = patch.legalRepresentative.trim();
    target.website = patch.website.trim();
    target.registeredCapital = patch.registeredCapital.trim();
    target.paidInCapital = patch.paidInCapital.trim();
    target.departments = [...new Set(patch.departments.map((item) => item.trim()).filter(Boolean))];
    await saveOrganizationStore(plugin, store);
    return target;
}

export async function renameMembershipDepartments(plugin: Plugin, orgId: string, renames: Record<string, string>): Promise<void> {
    if (!Object.keys(renames).length) return;
    const store = await loadMembershipStore(plugin);
    let changed = false;
    for (const membership of store.memberships) {
        if (membership.orgId !== orgId) continue;
        const next = renames[membership.role];
        if (!next || next === membership.role) continue;
        membership.role = next;
        changed = true;
    }
    if (changed) await saveMembershipStore(plugin, store);
}

export async function removeOrganization(plugin: Plugin, id: string): Promise<void> {
    const store = await loadOrganizationStore(plugin);
    store.organizations = store.organizations.filter((org) => org.id !== id);
    await saveOrganizationStore(plugin, store);
}

/* ------------------------------- 组织经历 ------------------------------- */

function normalizeMembershipDate(value: unknown): string {
    if (typeof value !== "string" || !value.trim()) return "";
    return parseDateString(value.trim()) ? value.trim() : "";
}

export function normalizeMembershipStore(raw: unknown): MembershipStore {
    let value = raw;
    if (typeof value === "string") {
        try { value = JSON.parse(value); } catch { value = null; }
    }
    const list = value && typeof value === "object" && Array.isArray((value as { memberships?: unknown }).memberships)
        ? (value as { memberships: unknown[] }).memberships
        : [];
    const seen = new Set<string>();
    const memberships: OrgMembership[] = [];
    for (const entry of list) {
        if (!entry || typeof entry !== "object") continue;
        const record = entry as Record<string, unknown>;
        const orgId = typeof record.orgId === "string" ? record.orgId : "";
        const personDocId = typeof record.personDocId === "string" ? record.personDocId : "";
        if (!orgId || !personDocId) continue;
        const id = typeof record.id === "string" && record.id ? record.id : `mem-${newNodeId()}`;
        if (seen.has(id)) continue;
        seen.add(id);
        memberships.push({
            id,
            orgId,
            personDocId,
            role: typeof record.role === "string" ? record.role : "",
            position: typeof record.position === "string" ? record.position : "",
            startDate: normalizeMembershipDate(record.startDate),
            endDate: normalizeMembershipDate(record.endDate),
            status: normalizeOrgStatus(record.status),
            createdAt: typeof record.createdAt === "number" ? record.createdAt : Date.now(),
        });
    }
    return { version: 1, memberships };
}

export async function loadMembershipStore(plugin: Plugin): Promise<MembershipStore> {
    try {
        const raw = await plugin.loadData(MEMBERSHIPS_FILE);
        const migrated = migrateStoreValue("memberships", raw, 1);
        return recordStoreRevision(normalizeMembershipStore(migrated), raw);
    } catch (error) {
        if (error instanceof StoreSchemaError) throw error;
        return { version: 1, memberships: [] };
    }
}

export async function saveMembershipStore(plugin: Plugin, store: MembershipStore): Promise<void> {
    await withStoreSave(plugin, MEMBERSHIPS_FILE, store, async () => {
        const result = await plugin.saveData(MEMBERSHIPS_FILE, store);
        if (result && typeof result === "object" && "code" in result && (result as { code: number }).code !== 0) {
            throw new Error("组织经历保存失败");
        }
    });
}

export interface MembershipInput {
    orgId: string;
    personDocId: string;
    role?: string;
    position?: string;
    startDate?: string;
    endDate?: string;
    status?: OrgMembershipStatus;
}

function validateMembership(input: MembershipInput): { startDate: string; endDate: string } {
    const startDate = normalizeMembershipDate(input.startDate);
    const endDate = normalizeMembershipDate(input.endDate);
    if (input.startDate && !startDate) throw new Error("开始日期格式不正确，应为 YYYY-MM-DD");
    if (input.endDate && !endDate) throw new Error("结束日期格式不正确，应为 YYYY-MM-DD");
    if (startDate && endDate && startDate > endDate) throw new Error("开始日期不能晚于结束日期");
    return { startDate, endDate };
}

export async function addMemberships(plugin: Plugin, inputs: MembershipInput[]): Promise<OrgMembership[]> {
    const store = await loadMembershipStore(plugin);
    const created: OrgMembership[] = [];
    for (const input of inputs) {
        if (!input.orgId || !input.personDocId) continue;
        const { startDate, endDate } = validateMembership(input);
        const membership: OrgMembership = {
            id: `mem-${newNodeId()}`,
            orgId: input.orgId,
            personDocId: input.personDocId,
            role: (input.role ?? "").trim(),
            position: (input.position ?? "").trim(),
            startDate,
            endDate,
            status: normalizeOrgStatus(input.status ?? "current"),
            createdAt: Date.now(),
        };
        store.memberships.push(membership);
        created.push(membership);
    }
    if (created.length) await saveMembershipStore(plugin, store);
    return created;
}

export async function updateMembership(
    plugin: Plugin,
    id: string,
    patch: { role: string; position: string; startDate: string; endDate: string; status: OrgMembershipStatus },
): Promise<OrgMembership> {
    const store = await loadMembershipStore(plugin);
    const target = store.memberships.find((membership) => membership.id === id);
    if (!target) throw new Error("这段组织经历不存在，可能已在其他窗口删除");
    const { startDate, endDate } = validateMembership({
        orgId: target.orgId, personDocId: target.personDocId,
        startDate: patch.startDate, endDate: patch.endDate,
    });
    target.role = patch.role.trim();
    target.position = patch.position.trim();
    target.startDate = startDate;
    target.endDate = endDate;
    target.status = normalizeOrgStatus(patch.status);
    await saveMembershipStore(plugin, store);
    return target;
}

export async function removeMembership(plugin: Plugin, id: string): Promise<void> {
    const store = await loadMembershipStore(plugin);
    store.memberships = store.memberships.filter((membership) => membership.id !== id);
    await saveMembershipStore(plugin, store);
}

export async function removeMembershipsForPerson(plugin: Plugin, personDocId: string): Promise<void> {
    const store = await loadMembershipStore(plugin);
    const next = store.memberships.filter((membership) => membership.personDocId !== personDocId);
    if (next.length !== store.memberships.length) {
        store.memberships = next;
        await saveMembershipStore(plugin, store);
    }
}

export async function removeMembershipsForOrg(plugin: Plugin, orgId: string): Promise<void> {
    const store = await loadMembershipStore(plugin);
    const next = store.memberships.filter((membership) => membership.orgId !== orgId);
    if (next.length !== store.memberships.length) {
        store.memberships = next;
        await saveMembershipStore(plugin, store);
    }
}

/** 旧数据迁移：联系人「单位」字段有值但还没有组织经历时，补一段当前经历。 */
export async function syncLegacyMemberships(plugin: Plugin, contacts: Contact[], organizations: Organization[], preloaded?: MembershipStore): Promise<MembershipStore> {
    const store = preloaded ?? await loadMembershipStore(plugin);
    const byName = new Map(organizations.map((org) => [org.name, org]));
    const linked = new Set(store.memberships.map((membership) => `${membership.personDocId}|${membership.orgId}`));
    let changed = false;
    for (const contact of contacts) {
        const name = contact.org.trim();
        if (!name) continue;
        const org = byName.get(name);
        if (!org) continue;
        const key = `${contact.docId}|${org.id}`;
        if (linked.has(key)) continue;
        addLegacyMembership(store, org, contact, linked);
        changed = true;
    }
    if (changed) await saveMembershipStore(plugin, store);
    return store;
}

function addLegacyMembership(store: MembershipStore, org: Organization, contact: Contact, linked: Set<string>): void {
    store.memberships.push({
        id: `mem-${newNodeId()}`,
        orgId: org.id,
        personDocId: contact.docId,
        role: "",
        position: contact.title.trim(),
        startDate: "",
        endDate: "",
        status: "current",
        createdAt: Date.now(),
    });
    linked.add(`${contact.docId}|${org.id}`);
}

export function membershipsForOrg(store: MembershipStore, orgId: string): OrgMembership[] {
    return store.memberships.filter((membership) => membership.orgId === orgId);
}

export function membershipsForPerson(store: MembershipStore, personDocId: string): OrgMembership[] {
    return store.memberships.filter((membership) => membership.personDocId === personDocId);
}

/** 主组织：优先当前经历，其次最近一段经历。 */
export function primaryOrgForPerson(memberships: OrgMembership[], organizations: Organization[]): Organization | null {
    const byId = new Map(organizations.map((org) => [org.id, org]));
    const usable = memberships.filter((membership) => byId.has(membership.orgId));
    if (!usable.length) return null;
    const rank = (membership: OrgMembership): number => (isActiveStatus(membership.status) ? 2 : 1);
    usable.sort((a, b) => rank(b) - rank(a) || (b.endDate || b.startDate || "").localeCompare(a.endDate || a.startDate || "") || b.createdAt - a.createdAt);
    return byId.get(usable[0].orgId) ?? null;
}

/** 把联系人的「单位」列同步成主组织名称；没有组织经历的联系人保持原值。 */
export async function reconcilePrimaryOrgs(
    plugin: Plugin,
    settings: ContactsSettings,
    contacts: Contact[],
    memberships: OrgMembership[],
    organizations: Organization[],
    options: { clearUnlinked?: boolean } = {},
): Promise<number> {
    const keyId = settings.fieldMap.org;
    if (!keyId) return 0;
    const byId = new Map(organizations.map((org) => [org.id, org]));
    const byPerson = new Map<string, OrgMembership[]>();
    for (const membership of memberships) {
        const list = byPerson.get(membership.personDocId);
        if (list) list.push(membership); else byPerson.set(membership.personDocId, [membership]);
    }
    const updates: Array<{ itemId: string; name: string }> = [];
    for (const contact of contacts) {
        const list = byPerson.get(contact.docId) ?? [];
        if (!list.length && !options.clearUnlinked) continue; // 保留旧数据，等迁移完成
        const primary = primaryOrgForPerson(list, organizations);
        const name = primary ? byId.get(primary.id)?.name ?? "" : "";
        if (contact.org.trim() === name) continue;
        updates.push({ itemId: contact.itemId, name });
    }
    await Promise.all(updates.map((update) => setCell(settings.avId, keyId, update.itemId, { text: { content: update.name } })));
    if (updates.length) await flushTransaction();
    return updates.length;
}

export function membershipDateText(membership: OrgMembership): string {
    const start = membership.startDate ? membership.startDate.replace(/-/g, ".") : "时间未填";
    const end = membership.endDate ? membership.endDate.replace(/-/g, ".") : "至今";
    if (!isActiveStatus(membership.status)) return `${start} – ${end === "至今" ? "时间未填" : end}`;
    return `${start} – ${membership.endDate ? end : "至今"}`;
}

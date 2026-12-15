/** 联系人纯函数：草稿校验、行 → 联系人投影、联系人 → 单元格写入计划。 */
import type { AvRow, AvValue, CellPayload } from "../api/av";
import type { Contact, ContactDraft, FieldKey } from "../types";
import { emailLooksValid, msToDate, titleError } from "./format";
import { nextBirthday } from "./birthday";
import { lunarToSolar } from "./lunar";


export function emptyDraft(): ContactDraft {
    return {
        name: "", englishName: "", phone: "", email: "", wechat: "",
        birthday: "", isLunar: false, group: "", tags: [], org: "", title: "",
        relationship: "", address: "", city: "", nativePlace: "", hobbies: "", financial: "", carPlate: "", carBrand: "", taboos: "", note: "",
        relatedItemIds: [],
    };
}

export function contactToDraft(contact: Contact): ContactDraft {
    return {
        name: contact.name,
        englishName: contact.englishName,
        phone: contact.phone,
        email: contact.email,
        wechat: contact.wechat,
        birthday: contact.birthday,
        isLunar: contact.isLunar,
        group: contact.group,
        tags: [...contact.tags],
        org: contact.org,
        title: contact.title,
        relationship: contact.relationship,
        address: contact.address,
        homeLng: contact.homeLng,
        homeLat: contact.homeLat,
        homeMapAddress: contact.homeMapAddress,
        city: contact.city,
        nativePlace: contact.nativePlace,
        hobbies: contact.hobbies,
        financial: contact.financial,
        carPlate: contact.carPlate,
        carBrand: contact.carBrand,
        taboos: contact.taboos,
        note: contact.note,
        photo: contact.photo ?? "",
        relatedItemIds: [...contact.relatedItemIds],
    };
}

export function validateDraft(draft: ContactDraft): string[] {
    const errors: string[] = [];
    const nameProblem = titleError(draft.name);
    if (nameProblem) errors.push(nameProblem);
    if (draft.email.trim() && !emailLooksValid(draft.email.trim())) errors.push("邮箱格式不正确");
    if (draft.birthday.trim()) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.birthday)) {
            errors.push("生日格式应为 YYYY-MM-DD");
        } else {
            const [year, month, day] = draft.birthday.split("-").map(Number);
            if (draft.isLunar) {
                if (!lunarToSolar(year, month, day)) errors.push("农历生日不是有效日期");
            } else {
                const date = new Date(year, month - 1, day);
                if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
                    errors.push("生日不是有效日期");
                }
            }
        }
    }
    return errors;
}

export function invertFieldMap(fieldMap: Record<FieldKey, string>): Record<string, FieldKey> {
    const inverted: Record<string, FieldKey> = {};
    for (const [key, value] of Object.entries(fieldMap)) inverted[value] = key as FieldKey;
    return inverted;
}

function relationIds(value: AvValue): string[] {
    const relation = value.relation;
    if (!relation) return [];
    if (Array.isArray(relation.blockIDs)) return relation.blockIDs.filter((id): id is string => typeof id === "string");
    if (Array.isArray(relation.contents)) {
        return relation.contents
            .map((entry) => entry?.blockID)
            .filter((id): id is string => typeof id === "string");
    }
    return [];
}

/** 渲染行 → 联系人。缺字段、未知字段都跳过，不因一格坏数据丢掉整行。 */
export function contactFromRow(row: AvRow, keyToField: Record<string, FieldKey>): Contact | null {
    const contact: Contact = {
        docId: "", itemId: row.id, name: "", englishName: "",
        phone: "", email: "", wechat: "",
        birthday: "", isLunar: false, group: "", tags: [], org: "", title: "",
        relationship: "", address: "", city: "", nativePlace: "", hobbies: "", financial: "", carPlate: "", carBrand: "", taboos: "", note: "",
        relatedItemIds: [],
    };
    for (const cell of row.cells) {
        const value = cell.value;
        if (!value || typeof value !== "object") continue;
        if (value.type === "block") {
            contact.docId = value.block?.id ?? "";
            contact.name = value.block?.content ?? "";
            const blockMeta = value as unknown as { createdAt?: number; updatedAt?: number; updated?: number };
            if (typeof blockMeta.createdAt === "number") contact.createdAt = blockMeta.createdAt;
            if (typeof blockMeta.updatedAt === "number") contact.updatedAt = blockMeta.updatedAt;
            else if (typeof blockMeta.updated === "number") contact.updatedAt = blockMeta.updated;
            continue;
        }
        const field = keyToField[value.keyID];
        if (!field) continue;
        switch (field) {
            case "phone": contact.phone = value.phone?.content ?? ""; break;
            case "email": contact.email = value.email?.content ?? ""; break;
            case "wechat": contact.wechat = value.text?.content ?? ""; break;
            case "birthday":
                contact.birthday = value.date?.isNotEmpty === false ? "" : msToDate(value.date?.content);
                break;
            case "lunarBirthday": contact.isLunar = value.checkbox?.checked === true; break;
            case "group": contact.group = value.mSelect?.[0]?.content ?? ""; break;
            case "tags": contact.tags = (value.mSelect ?? []).map((option) => option.content).filter(Boolean); break;
            case "org": contact.org = value.text?.content ?? ""; break;
            case "title": contact.title = value.text?.content ?? ""; break;
            case "englishName": contact.englishName = value.text?.content ?? ""; break;
            case "relationship": contact.relationship = value.text?.content ?? ""; break;
            case "address": contact.address = value.text?.content ?? ""; break;
            case "city": contact.city = value.text?.content ?? ""; break;
            case "nativePlace": contact.nativePlace = value.text?.content ?? ""; break;
            case "hobbies": contact.hobbies = value.text?.content ?? ""; break;
            case "financial": contact.financial = value.text?.content ?? ""; break;
            case "carPlate": contact.carPlate = value.text?.content ?? ""; break;
            case "carBrand": contact.carBrand = value.text?.content ?? ""; break;
            case "taboos": contact.taboos = value.text?.content ?? ""; break;
            case "note": contact.note = value.text?.content ?? ""; break;
            case "related": contact.relatedItemIds = relationIds(value); break;
        }
    }
    if (!contact.docId || !contact.name) return null;
    return contact;
}

function selectOptions(values: string[]): Array<{ content: string; color: string }> {
    return values.filter(Boolean).map((content, index) => ({ content, color: String((index % 14) + 1) }));
}

/** 联系人 → 逐字段写入计划；空值也写，保证编辑时能清空。 */
export function draftToCells(draft: ContactDraft, fieldMap: Record<FieldKey, string>): Array<{ keyId: string; value: CellPayload }> {
    const cells: Array<{ keyId: string; value: CellPayload }> = [];
    const push = (key: FieldKey, value: CellPayload) => {
        const keyId = fieldMap[key];
        if (keyId) cells.push({ keyId, value });
    };
    push("phone", { phone: { content: draft.phone.trim() } });
    push("email", { email: { content: draft.email.trim() } });
    push("wechat", { text: { content: draft.wechat.trim() } });
    const [year, month, day] = draft.birthday ? draft.birthday.split("-").map(Number) : [0, 0, 0];
    if (draft.birthday && year && month && day) {
        const ms = new Date(year, month - 1, day).getTime();
        push("birthday", { date: { content: ms, isNotEmpty: true, isNotTime: true } });
    } else {
        push("birthday", { date: { content: 0, isNotEmpty: false, isNotTime: true } });
    }
    push("lunarBirthday", { checkbox: { checked: draft.isLunar } });
    push("group", { mSelect: selectOptions([draft.group.trim()]) });
    push("tags", { mSelect: selectOptions(draft.tags.map((tag) => tag.trim())) });
    push("org", { text: { content: draft.org.trim() } });
    push("title", { text: { content: draft.title.trim() } });
    push("englishName", { text: { content: draft.englishName.trim() } });
    push("relationship", { text: { content: draft.relationship.trim() } });
    push("address", { text: { content: draft.address.trim() } });
    push("city", { text: { content: draft.city.trim() } });
    push("nativePlace", { text: { content: draft.nativePlace.trim() } });
    push("hobbies", { text: { content: draft.hobbies.trim() } });
    push("financial", { text: { content: draft.financial.trim() } });
    push("carPlate", { text: { content: draft.carPlate.trim() } });
    push("carBrand", { text: { content: draft.carBrand.trim() } });
    push("taboos", { text: { content: draft.taboos.trim() } });
    push("note", { text: { content: draft.note.trim() } });
    push("related", { relation: { blockIDs: [...new Set(draft.relatedItemIds)] } });
    return cells;
}

const searchIndexCache = new WeakMap<Contact, string>();

export function contactMatches(contact: Contact, query: string): boolean {
    const value = query.trim().toLowerCase();
    if (!value) return true;
    let haystack = searchIndexCache.get(contact);
    if (haystack === undefined) {
        haystack = [
            contact.name, contact.englishName, contact.phone, contact.email, contact.wechat,
            contact.org, contact.title, contact.relationship, contact.address, contact.city, contact.nativePlace, contact.hobbies,
            contact.financial, contact.carPlate, contact.carBrand, contact.taboos, contact.note, contact.group, ...contact.tags,
        ].join("\u0000").toLowerCase();
        searchIndexCache.set(contact, haystack);
    }
    return haystack.includes(value);
}

const nameCollator = new Intl.Collator("zh-Hans-CN", { sensitivity: "base", numeric: true });
// 常见多音姓氏的姓氏读音；其余字符交给 Intl.Collator 的拼音排序。
const SURNAME_HOMOPHONES: Record<string, string> = {
    曾: "增", 单: "山", 解: "谢", 仇: "求", 区: "欧", 查: "扎", 乐: "月",
    燕: "烟", 盖: "葛", 尉迟: "玉迟", 澹台: "谈台", 长孙: "长松",
};

function pinyinKey(name: string): string {
    for (const [surname, homophone] of Object.entries(SURNAME_HOMOPHONES)) {
        if (name.startsWith(surname)) return `${homophone}${name.slice(surname.length)}`;
    }
    return name;
}

export function sortContacts(contacts: Contact[], mode: "name" | "recent" | "birthday", direction: "asc" | "desc" = "asc"): Contact[] {
    const list = [...contacts];
    if (mode === "name") {
        // 按拼音排序，处理“曾/单/解”等作为姓氏时的多音字读法。
        list.sort((a, b) => nameCollator.compare(pinyinKey(a.name), pinyinKey(b.name)) || nameCollator.compare(a.name, b.name));
    } else if (mode === "recent") {
        list.sort((a, b) => (a.updatedAt ?? a.createdAt ?? 0) - (b.updatedAt ?? b.createdAt ?? 0) || nameCollator.compare(pinyinKey(a.name), pinyinKey(b.name)));
    } else {
        // 按“下一次生日”排序，必须把农历换算成实际公历日期，不能直接比原始字符串。
        const today = new Date();
        const upcoming = new Map(list.map((contact) => [contact.itemId, nextBirthday(contact, today)]));
        list.sort((a, b) => {
            const left = upcoming.get(a.itemId);
            const right = upcoming.get(b.itemId);
            if (left && right) return left.days - right.days || left.nextDate.localeCompare(right.nextDate) || a.name.localeCompare(b.name, "zh-Hans-CN");
            if (left) return -1;
            if (right) return 1;
            return a.name.localeCompare(b.name, "zh-Hans-CN");
        });
    }
    if (direction === "desc") list.reverse();
    return list;
}

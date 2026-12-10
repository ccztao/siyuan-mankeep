/** vCard 3.0 读写（兼容读取 2.1/4.0 的常见写法）。纯函数，便于单测。 */
import type { Contact } from "../types";

export interface VCardEntry {
    name: string;
    englishName: string;
    phone: string;
    email: string;
    birthday: string;
    isLunar: boolean;
    group: string;
    tags: string[];
    org: string;
    title: string;
    relationship: string;
    address: string;
    city: string;
    nativePlace: string;
    hobbies: string;
    financial: string;
    carPlate: string;
    carBrand: string;
    taboos: string;
    note: string;
    /** 原始卡片里识别到但没映射的属性，仅用于提示 */
    unsupported: string[];
}

function unescapeValue(value: string): string {
    return value
        .replace(/\\[nN]/g, "\n")
        .replace(/\\,/g, ",")
        .replace(/\\;/g, ";")
        .replace(/\\\\/g, "\\");
}

function decodeQuotedPrintable(value: string): string {
    const bytes: number[] = [];
    const text = value.replace(/=\r?\n/g, "");
    for (let i = 0; i < text.length; i += 1) {
        const char = text[i];
        if (char === "=" && /^[0-9a-fA-F]{2}$/.test(text.slice(i + 1, i + 3))) {
            bytes.push(parseInt(text.slice(i + 1, i + 3), 16));
            i += 2;
        } else {
            for (const byte of new TextEncoder().encode(char)) bytes.push(byte);
        }
    }
    try {
        return new TextDecoder("utf-8").decode(new Uint8Array(bytes));
    } catch {
        return value;
    }
}

interface RawProperty {
    name: string;
    params: Record<string, string>;
    value: string;
}

function parseLine(line: string): RawProperty | null {
    const colon = line.indexOf(":");
    if (colon <= 0) return null;
    const head = line.slice(0, colon);
    const rawValue = line.slice(colon + 1);
    const parts: string[] = [];
    let current = "";
    let quoted = false;
    for (const char of head) {
        if (char === '"') quoted = !quoted;
        if (char === ";" && !quoted) {
            parts.push(current);
            current = "";
        } else {
            current += char;
        }
    }
    parts.push(current);
    const name = (parts.shift() ?? "").trim().toUpperCase();
    if (!name) return null;
    const params: Record<string, string> = {};
    for (const part of parts) {
        const eq = part.indexOf("=");
        if (eq > 0) params[part.slice(0, eq).trim().toUpperCase()] = part.slice(eq + 1).replace(/^"|"$/g, "");
        else if (part.trim()) params.TYPE = [params.TYPE, part.trim()].filter(Boolean).join(",");
    }
    let value = rawValue;
    if ((params.ENCODING ?? "").toUpperCase().includes("QUOTED-PRINTABLE")) value = decodeQuotedPrintable(value);
    return { name, params, value };
}

function splitTopLevel(value: string, separator: string): string[] {
    const parts: string[] = [];
    let current = "";
    let escaped = false;
    for (const char of value) {
        if (escaped) {
            current += char;
            escaped = false;
            continue;
        }
        if (char === "\\") {
            current += char;
            escaped = true;
            continue;
        }
        if (char === separator) {
            parts.push(current);
            current = "";
        } else {
            current += char;
        }
    }
    parts.push(current);
    return parts;
}

function nameFromN(value: string): string {
    const parts = splitTopLevel(value, ";").map((part) => unescapeValue(part).trim());
    const [family = "", given = "", additional = "", prefix = "", suffix = ""] = parts;
    if (/[\u4e00-\u9fa5]/.test(family + given)) return `${family}${given}${additional}`.trim();
    return [prefix, given, additional, family, suffix].filter(Boolean).join(" ").trim();
}

function normalizeBirthday(value: string): string {
    const trimmed = value.trim();
    let match = trimmed.match(/^(\d{4})-?(\d{2})-?(\d{2})$/);
    if (match) return `${match[1]}-${match[2]}-${match[3]}`;
    match = trimmed.match(/^--(\d{2})-?(\d{2})$/);
    if (match) return `1900-${match[1]}-${match[2]}`;
    match = trimmed.match(/^(\d{4})(\d{2})(\d{2})/);
    if (match) return `${match[1]}-${match[2]}-${match[3]}`;
    return "";
}

export function parseVCard(text: string): VCardEntry[] {
    const normalized = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").replace(/\n[ \t]/g, "");
    const lines = normalized.split("\n");
    const entries: VCardEntry[] = [];
    let current: RawProperty[] | null = null;
    for (const line of lines) {
        const trimmed = line.trim();
        if (/^BEGIN:VCARD$/i.test(trimmed)) {
            current = [];
            continue;
        }
        if (/^END:VCARD$/i.test(trimmed)) {
            if (current?.length) {
                const entry = buildEntry(current);
                if (entry) entries.push(entry);
            }
            current = null;
            continue;
        }
        if (!current) continue;
        const property = parseLine(line);
        if (property) current.push(property);
    }
    return entries;
}

function addressFromAdr(value: string): string {
    const parts = splitTopLevel(value, ";").map((part) => unescapeValue(part).trim());
    const [, extended, street, locality, region, postal, country] = parts;
    return [country, region, locality, street, extended, postal].filter(Boolean).join(" ");
}

function buildEntry(properties: RawProperty[]): VCardEntry | null {
    let name = "";
    let englishName = "";
    let nName = "";
    let phone = "";
    let email = "";
    let birthday = "";
    let isLunar = false;
    let group = "";
    const tags: string[] = [];
    let org = "";
    let title = "";
    let relationship = "";
    let address = "";
    let city = "";
    let nativePlace = "";
    let hobbies = "";
    let financial = "";
    let carPlate = "";
    let carBrand = "";
    let taboos = "";
    let note = "";
    const supported = new Set(["FN", "N", "NICKNAME", "TEL", "EMAIL", "BDAY", "X-LUNAR-BDAY", "ORG", "TITLE", "X-RELATIONSHIP", "ADR", "X-CITY", "X-NATIVE-PLACE", "X-HOBBIES", "X-FINANCIAL", "X-CAR-PLATE", "X-CAR-BRAND", "X-TABOO", "CATEGORIES", "NOTE", "VERSION", "PRODID", "REV", "UID"]);
    const unsupported: string[] = [];
    for (const property of properties) {
        const value = unescapeValue(property.value).trim();
        switch (property.name) {
            case "FN": if (!name) name = value; break;
            case "NICKNAME": if (!englishName) englishName = value; break;
            case "N": if (!nName) nName = property.value; break;
            case "TEL": if (!phone) phone = value.replace(/\s+/g, " "); break;
            case "EMAIL": if (!email) email = value; break;
            case "BDAY": if (!birthday) birthday = normalizeBirthday(value); break;
            case "X-LUNAR-BDAY": isLunar = /true|1|yes/i.test(value); break;
            case "ORG": if (!org) org = value.split(";")[0].trim(); break;
            case "TITLE": if (!title) title = value; break;
            case "X-RELATIONSHIP": if (!relationship) relationship = value; break;
            case "ADR": if (!address) address = addressFromAdr(property.value); break;
            case "X-CITY": if (!city) city = value; break;
            case "X-NATIVE-PLACE": if (!nativePlace) nativePlace = value; break;
            case "X-HOBBIES": if (!hobbies) hobbies = value; break;
            case "X-FINANCIAL": if (!financial) financial = value; break;
            case "X-CAR-PLATE": if (!carPlate) carPlate = value; break;
            case "X-CAR-BRAND": if (!carBrand) carBrand = value; break;
            case "X-TABOO": if (!taboos) taboos = value; break;
            case "CATEGORIES":
                for (const tag of splitTopLevel(value, ",")) {
                    const clean = unescapeValue(tag).trim();
                    if (clean && !tags.includes(clean)) tags.push(clean);
                }
                break;
            case "NOTE": if (!note) note = value; break;
            default:
                if (!supported.has(property.name) && !unsupported.includes(property.name)) unsupported.push(property.name);
        }
    }
    if (!name && nName) name = nameFromN(nName);
    if (!name) return null;
    // 分组也允许写在 CATEGORIES 的第一项（部分导出器这么干）
    if (!group && tags.length && /^(家人|亲戚|朋友|同事|同学|客户|合作|其他)$/.test(tags[0])) {
        group = tags.shift() ?? "";
    }
    return { name, englishName, phone, email, birthday, isLunar, group, tags, org, title, relationship, address, city, nativePlace, hobbies, financial, carPlate, carBrand, taboos, note, unsupported };
}

function esc(value: string): string {
    return value.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/;/g, "\\;").replace(/,/g, "\\,");
}

export function contactToVCard(contact: Contact): string {
    const lines = [
        "BEGIN:VCARD",
        "VERSION:3.0",
        `FN:${esc(contact.name)}`,
        `N:${esc(contact.name)};;;;`,
    ];
    if (contact.phone) lines.push(`TEL;TYPE=CELL:${esc(contact.phone)}`);
    if (contact.email) lines.push(`EMAIL;TYPE=INTERNET:${esc(contact.email)}`);
    if (contact.birthday) {
        lines.push(`BDAY:${contact.birthday}`);
        if (contact.isLunar) lines.push("X-LUNAR-BDAY:TRUE");
    }
    if (contact.englishName) lines.push(`NICKNAME:${esc(contact.englishName)}`);
    if (contact.org) lines.push(`ORG:${esc(contact.org)}`);
    if (contact.title) lines.push(`TITLE:${esc(contact.title)}`);
    if (contact.relationship) lines.push(`X-RELATIONSHIP:${esc(contact.relationship)}`);
    if (contact.address) lines.push(`ADR:;;${esc(contact.address)};;;;`);
    if (contact.city) lines.push(`X-CITY:${esc(contact.city)}`);
    if (contact.nativePlace) lines.push(`X-NATIVE-PLACE:${esc(contact.nativePlace)}`);
    if (contact.hobbies) lines.push(`X-HOBBIES:${esc(contact.hobbies)}`);
    if (contact.financial) lines.push(`X-FINANCIAL:${esc(contact.financial)}`);
    if (contact.carPlate) lines.push(`X-CAR-PLATE:${esc(contact.carPlate)}`);
    if (contact.carBrand) lines.push(`X-CAR-BRAND:${esc(contact.carBrand)}`);
    if (contact.taboos) lines.push(`X-TABOO:${esc(contact.taboos)}`);
    if (contact.note) lines.push(`NOTE:${esc(contact.note)}`);
    if (contact.group) lines.push(`CATEGORIES:${esc(contact.group)}`);
    if (contact.tags.length) lines.push(`CATEGORIES:${contact.tags.map(esc).join(",")}`);
    lines.push("END:VCARD");
    return lines.join("\r\n");
}

export function contactsToVCard(contacts: Contact[]): string {
    return contacts.map(contactToVCard).join("\r\n");
}

/** 解码 .vcf 文件：优先 UTF-8，出现替换字符时尝试 GBK。 */
export function decodeVcfBuffer(buffer: ArrayBuffer): string {
    const bytes = new Uint8Array(buffer);
    if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
    if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
    const utf8 = new TextDecoder("utf-8", { fatal: false }).decode(bytes).replace(/^\uFEFF/, "");
    if (!utf8.includes("\uFFFD")) return utf8;
    try {
        return new TextDecoder("gbk").decode(bytes);
    } catch {
        return utf8;
    }
}

export function downloadText(filename: string, content: string, mime = "text/plain;charset=utf-8"): void {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

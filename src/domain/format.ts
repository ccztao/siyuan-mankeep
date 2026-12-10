/** 日期、文案与小工具（无 IO，可单测）。 */

export function pad2(value: number): string {
    return String(value).padStart(2, "0");
}

/** 本地日期 → YYYY-MM-DD */
export function dateToString(date: Date): string {
    return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function todayString(now = new Date()): string {
    return dateToString(now);
}

/** 严格解析 YYYY-MM-DD；非法返回 null */
export function parseDateString(value: string): Date | null {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const [year, month, day] = value.split("-").map(Number);
    const date = new Date(year, month - 1, day);
    if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
    return date;
}

/** YYYY-MM-DD → 当地零点毫秒；非法返回 null */
export function dateToMs(value: string): number | null {
    const date = parseDateString(value);
    return date ? date.getTime() : null;
}

export function msToDate(ms: number | undefined | null): string {
    if (typeof ms !== "number" || !Number.isFinite(ms)) return "";
    const date = new Date(ms);
    if (Number.isNaN(date.getTime())) return "";
    return dateToString(date);
}

function utcDay(value: string): number | null {
    const date = parseDateString(value);
    if (!date) return null;
    return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000);
}

/** b - a 的天数；任一日期非法返回 null */
export function daysBetween(a: string, b: string): number | null {
    const left = utcDay(a);
    const right = utcDay(b);
    if (left === null || right === null) return null;
    return right - left;
}

export function addDays(value: string, days: number): string {
    const date = parseDateString(value);
    if (!date) return value;
    date.setDate(date.getDate() + days);
    return dateToString(date);
}

export function formatDateCN(value: string): string {
    const date = parseDateString(value);
    if (!date) return value;
    return `${date.getMonth() + 1} 月 ${date.getDate()} 日`;
}

export function formatDateFullCN(value: string): string {
    const date = parseDateString(value);
    if (!date) return value;
    return `${date.getFullYear()} 年 ${date.getMonth() + 1} 月 ${date.getDate()} 日`;
}

export function weekdayCN(value: string): string {
    const date = parseDateString(value);
    if (!date) return "";
    return ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][date.getDay()];
}

export function initials(name: string): string {
    const trimmed = name.trim();
    if (!trimmed) return "?";
    // 中文取最后一个字更像称呼；英文取首字母
    if (/[\u4e00-\u9fa5]/.test(trimmed)) return trimmed.slice(-1);
    const parts = trimmed.split(/\s+/).filter(Boolean);
    return (parts[0]?.[0] ?? "?").toUpperCase() + (parts[1]?.[0]?.toUpperCase() ?? "");
}

const AVATAR_COLORS = ["#2a9d8f", "#457b9d", "#8e7dbe", "#e07a5f", "#d4a373", "#5f8d7a", "#6d7f8b", "#a06a7a"];

export function colorForName(name: string): string {
    let hash = 0;
    for (let i = 0; i < name.length; i += 1) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
    return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

export function relativeDays(days: number): string {
    if (days === 0) return "今天";
    if (days === 1) return "明天";
    if (days === 2) return "后天";
    if (days < 0) return `${-days} 天前`;
    return `${days} 天后`;
}

export function normalizeText(value: string): string {
    return value.trim().replace(/\s+/g, " ");
}

export function emailLooksValid(value: string): boolean {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

/** 文档标题不允许斜杠、反斜杠与控制字符。 */
export function titleError(name: string): string | null {
    const value = name.trim();
    if (!value) return "姓名不能为空";
    if (value.length > 80) return "姓名不能超过 80 个字符";
    if (/[\\/\u0000-\u001f\u007f]/.test(value)) return "姓名不能包含斜杠或控制字符";
    return null;
}

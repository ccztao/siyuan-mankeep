/** 生日计算：公历/农历的下一次发生日、周岁、提醒排序。 */
import type { BirthdayInfo, Contact } from "../types";
import { dateToString, daysBetween, parseDateString, todayString } from "./format";
import { formatLunar, lunarToSolar, solarToLunar } from "./lunar";

function solarNext(year: number, month: number, day: number, today: Date): Date | null {
    // 2 月 29 日在平年按 2 月 28 日过
    if (month === 2 && day === 29 && !(year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0))) day = 28;
    const candidate = new Date(year, month - 1, day);
    if (candidate.getFullYear() !== year || candidate.getMonth() !== month - 1 || candidate.getDate() !== day) return null;
    const todayStart = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    return candidate < todayStart ? null : candidate;
}

export function nextBirthday(contact: Contact, now = new Date()): BirthdayInfo | null {
    if (!contact.birthday) return null;
    const parsed = parseDateString(contact.birthday);
    if (!parsed) return null;
    const birthYear = parsed.getFullYear();
    const month = parsed.getMonth() + 1;
    const day = parsed.getDate();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    if (!contact.isLunar) {
        let candidate = solarNext(today.getFullYear(), month, day, today);
        if (!candidate) candidate = solarNext(today.getFullYear() + 1, month, day, today);
        if (!candidate) return null;
        const nextDate = dateToString(candidate);
        const days = daysBetween(todayString(today), nextDate);
        return { contact, nextDate, days: days ?? 0, age: birthYear > 1900 ? candidate.getFullYear() - birthYear : undefined };
    }

    const todayLunar = solarToLunar(today);
    if (!todayLunar) return null;
    for (let lunarYear = todayLunar.year; lunarYear <= todayLunar.year + 2; lunarYear += 1) {
        const candidate = lunarToSolar(lunarYear, month, day);
        if (!candidate) continue;
        const nextDate = dateToString(candidate);
        const days = daysBetween(todayString(today), nextDate);
        if (days !== null && days >= 0) {
            return {
                contact, nextDate, days,
                age: birthYear > 1900 ? lunarYear - birthYear : undefined,
                lunarText: formatLunar({ year: lunarYear, month, day, leap: false }),
            };
        }
    }
    return null;
}

export function upcomingBirthdays(contacts: Contact[], windowDays: number, now = new Date()): BirthdayInfo[] {
    return contacts
        .map((contact) => nextBirthday(contact, now))
        .filter((item): item is BirthdayInfo => item !== null && item.days <= windowDays)
        .sort((a, b) => a.days - b.days || a.contact.name.localeCompare(b.contact.name, "zh-Hans-CN"));
}

export function birthdayText(contact: Contact): string {
    if (!contact.birthday) return "未填写生日";
    const parsed = parseDateString(contact.birthday);
    if (!parsed) return contact.birthday;
    if (contact.isLunar) return `农历 ${formatLunar({ year: parsed.getFullYear(), month: parsed.getMonth() + 1, day: parsed.getDate(), leap: false })}`;
    return `${parsed.getMonth() + 1} 月 ${parsed.getDate()} 日`;
}

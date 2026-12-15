import type { ContactsSettings } from "../../types";

/** 只用备份中的可恢复偏好，保留当前工作区锚点和钥匙。 */
export function mergeRestoredSettings(current: ContactsSettings, backup: Partial<ContactsSettings> | undefined): ContactsSettings {
    if (!backup) return current;
    return {
        ...current,
        staleDays: typeof backup.staleDays === "number" ? backup.staleDays : current.staleDays,
        birthdayWindowDays: typeof backup.birthdayWindowDays === "number" ? backup.birthdayWindowDays : current.birthdayWindowDays,
        selfDocId: typeof backup.selfDocId === "string" ? backup.selfDocId : current.selfDocId,
        amapKey: typeof backup.amapKey === "string" ? backup.amapKey : current.amapKey,
    };
}

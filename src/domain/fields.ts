import type { FieldKey } from "../types";

export type AvFieldType =
    | "date"
    | "phone"
    | "email"
    | "text"
    | "url"
    | "select"
    | "mSelect"
    | "checkbox"
    | "relation";

export interface FieldSpec {
    key: FieldKey;
    name: string;
    type: AvFieldType;
    /** relation 的回链列名 */
    backName?: string;
}

/** 字段契约：只增不改；用户改列名不影响插件，因为插件记的是 keyID。 */
export const FIELD_SPECS: readonly FieldSpec[] = [
    { key: "phone", name: "电话", type: "phone" },
    { key: "email", name: "邮箱", type: "email" },
    { key: "wechat", name: "微信", type: "text" },
    { key: "birthday", name: "生日", type: "date" },
    { key: "lunarBirthday", name: "农历生日", type: "checkbox" },
    { key: "group", name: "分组", type: "select" },
    { key: "tags", name: "标签", type: "mSelect" },
    { key: "org", name: "单位", type: "text" },
    { key: "title", name: "职务", type: "text" },
    { key: "englishName", name: "英文名", type: "text" },
    { key: "relationship", name: "与我的关系", type: "text" },
    { key: "address", name: "家庭住址", type: "text" },
    { key: "city", name: "所在城市", type: "text" },
    { key: "nativePlace", name: "籍贯", type: "text" },
    { key: "hobbies", name: "兴趣爱好", type: "text" },
    { key: "financial", name: "财务状况", type: "text" },
    { key: "carPlate", name: "车牌号", type: "text" },
    { key: "carBrand", name: "车辆品牌", type: "text" },
    { key: "taboos", name: "禁忌", type: "text" },
    { key: "note", name: "备注", type: "text" },
    { key: "related", name: "相关人", type: "relation", backName: "被相关人" },
];

export const GROUP_OPTIONS = ["家人", "亲戚", "朋友", "同事", "同学", "客户", "合作", "其他"] as const;

export const GROUP_COLORS: Record<string, string> = {
    家人: "#d65b5b",
    亲戚: "#d98aa8",
    朋友: "#e0a04a",
    同事: "#4f9d7a",
    同学: "#4f86c6",
    客户: "#8b6bb8",
    合作: "#3f9aa8",
    其他: "#8a8f98",
};

export function fieldSpec(key: FieldKey): FieldSpec {
    const found = FIELD_SPECS.find((item) => item.key === key);
    if (!found) throw new Error(`未知字段：${key}`);
    return found;
}

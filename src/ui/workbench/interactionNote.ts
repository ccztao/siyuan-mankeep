/** 从反链来源文本生成互动备注，去掉 @ 提及与思源块引用。 */
export function interactionNoteWithoutMentions(text: string, contactName: string): string {
    let value = text || "";
    value = value.replace(/\[@[^\]]*\]\([^)]*\)/g, "");
    value = value.replace(/\(\([^)]*\)\)/g, "");
    if (contactName) {
        const escaped = contactName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        value = value.replace(new RegExp(`@\\s*${escaped}`, "g"), "");
    }
    value = value.replace(/@[\w\u4e00-\u9fa5·-]+/g, "");
    return value.replace(/\s{2,}/g, " ").trim();
}

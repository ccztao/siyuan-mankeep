import type { WorkbenchView } from "../../types";

export const SEARCHABLE_VIEWS: WorkbenchView[] = ["home", "people", "orgs", "graph", "map"];

export function isSearchableView(view: WorkbenchView): boolean {
    return SEARCHABLE_VIEWS.includes(view);
}

export function topSearchPlaceholder(view: WorkbenchView): string {
    if (view === "home") return "搜索联系人…";
    if (view === "people") return "搜索姓名、电话、邮箱、标签…";
    if (view === "orgs") return "搜索名称、类型、地址、备注…";
    if (view === "map") return "搜索姓名、地址、公司…";
    return "搜索联系人、组织…";
}

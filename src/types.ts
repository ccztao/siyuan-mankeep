/** 插件共享类型：设置、联系人、互动与视图状态。 */

export type FieldKey =
    | "phone"
    | "email"
    | "wechat"
    | "birthday"
    | "lunarBirthday"
    | "group"
    | "tags"
    | "org"
    | "title"
    | "englishName"
    | "relationship"
    | "address"
    | "city"
    | "nativePlace"
    | "hobbies"
    | "financial"
    | "carPlate"
    | "carBrand"
    | "taboos"
    | "note"
    | "related";

export interface ContactsSettings {
    version: 1;
    notebookId: string;
    notebookName: string;
    hostDocId: string;
    dbBlockId: string;
    avId: string;
    fieldMap: Record<FieldKey, string>;
    createdAt: string;
    /** 多久没联系算“该联系了”，默认 60 天 */
    staleDays: number;
    /** 生日提醒窗口，默认 30 天 */
    birthdayWindowDays: number;
    /** 被标记为「我」的联系人文档 ID；空串表示未设置 */
    selfDocId: string;
    /** 可选的高德 Web 服务 Key，用于门牌级地址解析 */
    amapKey: string;
    /** 地图页「默认城区」使用的省市县名称；空串表示未设置 */
    mapDefaultRegion: string;
    /** notebook: 独立笔记本；subfolder: 现有笔记本的下级文档 */
    storageMode?: "notebook" | "subfolder";
    /** 下级模式下的父级文档路径，例如 /Mankeep */
    parentPath?: string;
    /** 下级模式下的父级文档 ID */
    parentDocId?: string;
}

export interface Contact {
    docId: string;
    itemId: string;
    name: string;
    englishName: string;
    phone: string;
    email: string;
    wechat: string;
    /** YYYY-MM-DD；农历模式下年份是出生年、月日是农历月日 */
    birthday: string;
    isLunar: boolean;
    group: string;
    tags: string[];
    org: string;
    title: string;
    /** 与我的关系 / 如何称呼，例如：爸爸、大学室友、王总 */
    relationship: string;
    /** 家庭住址 */
    address: string;
    /** 家庭住址的高德坐标（GCJ-02），插件私有数据 */
    homeLng?: number;
    homeLat?: number;
    homeMapAddress?: string;
    /** 所在城市 */
    city: string;
    /** 籍贯 */
    nativePlace: string;
    hobbies: string;
    /** 财务状况，本地保存 */
    financial: string;
    carPlate: string;
    carBrand: string;
    /** 禁忌 / 过敏等 */
    taboos: string;
    note: string;
    /** 联系人照片，压缩后的 data URL，保存在插件私有数据 */
    photo?: string;
    relatedItemIds: string[];
    /** 由 render 响应带出的创建/更新时间，仅用于展示 */
    createdAt?: number;
    updatedAt?: number;
}

export interface ContactDraft {
    name: string;
    englishName: string;
    phone: string;
    email: string;
    wechat: string;
    birthday: string;
    isLunar: boolean;
    group: string;
    tags: string[];
    org: string;
    title: string;
    relationship: string;
    address: string;
    homeLng?: number;
    homeLat?: number;
    homeMapAddress?: string;
    city: string;
    nativePlace: string;
    hobbies: string;
    financial: string;
    carPlate: string;
    carBrand: string;
    taboos: string;
    note: string;
    photo?: string;
    relatedItemIds: string[];
}

export type InteractionKind = "meeting" | "call" | "voice" | "video" | "message" | "gift" | "other";

export interface Interaction {
    id: string;
    docId: string;
    /** YYYY-MM-DD */
    date: string;
    kind: InteractionKind;
    note: string;
    /** 见面地点，仅“见面”类型使用 */
    location?: string;
    /** 同一批多人互动共享的组 ID；单条互动为空 */
    groupId?: string;
    createdAt: number;
}

export interface InteractionStore {
    version: 1;
    events: Interaction[];
}

export type WorkbenchView = "home" | "calendar" | "people" | "graph" | "orgs" | "map" | "settings";

export type ToastKind = "info" | "success" | "error";

export interface ToastMessage {
    id: number;
    kind: ToastKind;
    text: string;
}

export interface BirthdayInfo {
    contact: Contact;
    /** 下一次生日的本地日期 YYYY-MM-DD */
    nextDate: string;
    /** 距今天数，0 = 今天 */
    days: number;
    /** 周岁（按下一次生日计算），未知为 undefined */
    age?: number;
    /** 农历展示文本，例如“五月二十” */
    lunarText?: string;
}


export type OrgKind = "company" | "school" | "government" | "group" | "other";

export type OrgMembershipStatus = "current" | "former" | "employed" | "left";

export interface Organization {
    id: string;
    name: string;
    /** 可选简称，用于关系图谱节点和紧凑展示 */
    shortName: string;
    kind: OrgKind;
    /** 组织地址，可为空 */
    address: string;
    /** 高德坐标（GCJ-02），保存地址时生成，用于地图页直接定位 */
    mapLng?: number;
    mapLat?: number;
    /** 坐标对应的地址，地址变化后坐标失效 */
    mapAddress?: string;
    note: string;
    /** 可选 logo，data URL（由组织表单压缩后写入） */
    logo: string;
    /** 单位/企业的成立或注册时间，YYYY-MM-DD，可为空 */
    foundedAt: string;
    /** 单位/企业的注册地址 */
    registeredAddress: string;
    /** 单位/企业的法人 */
    legalRepresentative: string;
    /** 单位/企业网址 */
    website: string;
    /** 单位/企业注册资本，单位为万元 */
    registeredCapital: string;
    /** 单位/企业实缴资本，单位为万元 */
    paidInCapital: string;
    /** 单位/企业部门列表 */
    departments: string[];
    createdAt: number;
}

export interface OrganizationInput {
    name: string;
    shortName: string;
    kind: OrgKind;
    address: string;
    mapLng?: number;
    mapLat?: number;
    mapAddress?: string;
    note: string;
    logo: string;
    foundedAt: string;
    registeredAddress: string;
    legalRepresentative: string;
    website: string;
    registeredCapital: string;
    paidInCapital: string;
    departments: string[];
    /** 仅用于保存时把旧部门名称迁移到新名称，不写入组织档案 */
    departmentRenames?: Record<string, string>;
}

export interface OrganizationStore {
    version: 1;
    organizations: Organization[];
}

/** 一段组织经历：某人在某组织的时间、角色与状态。 */
export interface OrgMembership {
    id: string;
    orgId: string;
    personDocId: string;
    /** 院系/专业/部门 */
    role: string;
    /** 职位/学历 */
    position: string;
    /** YYYY-MM-DD，可为空（旧数据迁移时未知） */
    startDate: string;
    /** YYYY-MM-DD，可为空表示至今/未知 */
    endDate: string;
    /** current = 在读/在职/在团；former = 毕业/离职/退出 */
    status: OrgMembershipStatus;
    createdAt: number;
}

export interface MembershipStore {
    version: 1;
    memberships: OrgMembership[];
}


export interface Anniversary {
    id: string;
    personDocId: string;
    /** 相识、结婚、恋爱、毕业等 */
    title: string;
    /** YYYY-MM-DD，按每年同月同日重复 */
    date: string;
    note: string;
    createdAt: number;
}

export interface AnniversaryStore {
    version: 1;
    anniversaries: Anniversary[];
}

export type LedgerCategory = "money" | "item" | "favor";
/** iOwe = 我欠对方；theyOwe = 对方欠我 */
export type LedgerDirection = "iOwe" | "theyOwe";

export interface LedgerEntry {
    id: string;
    personDocId: string;
    category: LedgerCategory;
    direction: LedgerDirection;
    /** 具体内容 */
    content: string;
    /** 金额；物品/人情可以填估值，0 表示未填 */
    amount: number;
    /** 发生时间 YYYY-MM-DD */
    occurredAt: string;
    /** 到期时间 YYYY-MM-DD，可选 */
    dueAt: string;
    settled: boolean;
    createdAt: number;
    updatedAt: number;
}

export interface LedgerStore {
    version: 1;
    entries: LedgerEntry[];
}

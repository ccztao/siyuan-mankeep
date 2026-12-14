export type Language = "zh" | "en";

export const LANGUAGE_OPTIONS: Array<{ value: Language; label: string; labelEn: string }> = [
    { value: "zh", label: "中文", labelEn: "Chinese" },
    { value: "en", label: "English", labelEn: "English" },
];

let current: Language = "zh";
let observer: MutationObserver | null = null;
const textOriginals = new WeakMap<Text, string>();
const attrOriginals = new WeakMap<Element, Record<string, string>>();
const ATTRS = ["placeholder", "title", "aria-label", "alt"];
const SKIP_SELECTOR = ".rm-contact-chip,.rm-org-name,.rm-backlink-row-text,.rm-calendar-person,.rm-search-result-name,.rm-search-result-sub,.rm-avatar,[data-no-i18n]";

/** 中文界面文案 → 英文。按整句优先，未命中的动态文案再做短语替换。 */
const PHRASES: Record<string, string> = {
    "首页": "Home",
    "日历": "Calendar",
    "联系人": "Contacts",
    "组织": "Organizations",
    "图谱": "Graph",
    "地图": "Map",
    "设置": "Settings",
    "新建联系人": "New contact",
    "新建组织": "New organization",
    "搜索联系人…": "Search contacts…",
    "搜索联系人...": "Search contacts…",
    "搜索姓名、电话、邮箱、标签…": "Name, phone, email or tag…",
    "搜索姓名、电话、邮箱、标签...": "Name, phone, email or tag…",
    "搜索姓名、地址、公司…": "Name, address or company…",
    "搜索姓名、地址、公司...": "Name, address or company…",
    "全部分组": "All groups",
    "按姓名": "Name",
    "按下次生日": "Next birthday",
    "最近更新": "Recently updated",
    "正序": "Asc",
    "倒序": "Desc",
    "卡片": "Cards",
    "表格": "Table",
    "全部": "All",
    "家庭": "Home",
    "公司": "Work",
    "省 / 直辖市": "Province",
    "城市": "City",
    "区 / 县": "District",
    "清除地区": "Clear region",
    "编辑": "Edit",
    "删除": "Delete",
    "关闭": "Close",
    "取消": "Cancel",
    "保存": "Save",
    "保存中…": "Saving…",
    "保存中...": "Saving…",
    "保存修改": "Save changes",
    "创建联系人": "Create contact",
    "创建组织": "Create organization",
    "加入互动": "Add interaction",
    "查看全部 →": "View all →",
    "查看全部": "View all",
    "上一页": "Previous",
    "下一页": "Next",
    "人": "contacts",
    "位联系人": "contacts",
    "个组织": "organizations",
    "个地址": "addresses",
    "条连线": "links",
    "条": "items",
    "我": "Me",
    "未分组": "Ungrouped",
    "无联系方式": "No contact details",
    "还没有联系方式": "No contact details yet",
    "未填写联系方式": "No contact details",
    "还没有联系人": "No contacts yet",
    "没有匹配的人": "No matching contacts",
    "新建第一个人，或从 vCard 导入通讯录。一人一篇文档，资料会同步到原生数据库。": "Create your first contact or import a vCard. One person, one document, synced with the native database.",
    "没有匹配的组织": "No matching organizations",
    "还没有组织": "No organizations yet",
    "新建一个学校、单位或团体，再从联系人里添加成员和经历。组织独立存在，不会创建人物文档。": "Create a school, company or group, then add members and experience from contacts.",
    "没有匹配的地址": "No matching addresses",
    "还没有可用地址": "No addresses yet",
    "先去「组织」页建立学校、单位或团体。": "Create a school, company or group on the Organizations page first.",
    "先在联系人里建几个人，并在“编辑资料 → 相关人”里连线。": "Create some contacts first and connect related people in Edit profile → Related people.",
    "还没有关系连线": "No relationship links yet",
    "还没有互动记录。记下第一次见面、电话或消息，首页的“该联系了”会开始工作。": "No interactions yet. Record a first meeting, call or message to activate overdue reminders.",
    "还没有往来账单": "No ledger entries yet",
    "还没有纪念日": "No anniversaries yet",
    "还没有组织经历": "No organization experience yet",
    "还没有成员": "No members yet",
    "还没有组织经历。去「组织」页把这个人加入学校或单位。": "No organization experience yet. Add this person to a school or company from Organizations.",
    "还没有组织经历，去「组织」页补充时间、状态和角色。": "No organization experience yet. Add dates, status and role from Organizations.",
    "近期没有生日": "No upcoming birthdays",
    "近期没有纪念日": "No upcoming anniversaries",
    "近期生日": "Upcoming birthdays",
    "近期纪念日": "Upcoming anniversaries",
    "近期联系": "Recent interactions",
    "近期联系了": "Recently contacted",
    "待联系": "Due to contact",
    "生日": "Birthday",
    "电话": "Phone",
    "邮箱": "Email",
    "微信": "WeChat",
    "备注": "Notes",
    "标签": "Tags",
    "方向": "Direction",
    "状态": "Status",
    "类型": "Type",
    "类别": "Category",
    "日期": "Date",
    "内容": "Notes",
    "金额 / 估值": "Amount / value",
    "到期时间": "Due date",
    "发生时间": "Date",
    "已结清": "Settled",
    "已逾期": "Overdue",
    "加入组织": "Add to organization",
    "添加成员": "Add member",
    "添加组织经历": "Add organization",
    "添加纪念日": "Add anniversary",
    "添加联系人": "Add contact",
    "添加互动": "Add interaction",
    "记一笔": "Add entry",
    "记一笔往来": "Add ledger entry",
    "资料": "Profile",
    "互动与往来": "Interactions & ledger",
    "互动记录": "Interactions",
    "往来账单": "Ledger",
    "组织经历": "Organization history",
    "相关人": "Related people",
    "相关人（重点）": "Related people (priority)",
    "家庭住址": "Home address",
    "所在城市": "Current city",
    "籍贯": "Native place",
    "兴趣爱好": "Interests",
    "财务状况": "Financial status",
    "车辆": "Vehicle",
    "车辆品牌": "Vehicle brand",
    "车牌号": "License plate",
    "禁忌 / 过敏": "Taboos / allergies",
    "英文名": "English name",
    "与我的关系": "Relationship to me",
    "姓名": "Name",
    "单位": "Organization",
    "职位 / 学历": "Role / degree",
    "开始日期": "Start date",
    "结束日期": "End date",
    "职务 / 专业": "Role / major",
    "组织名称": "Organization name",
    "简称": "Short name",
    "地址": "Address",
    "办公地址": "Office address",
    "官网": "Website",
    "法人": "Legal representative",
    "注册地址": "Registered address",
    "注册资本": "Registered capital",
    "实缴资本": "Paid-in capital",
    "成立时间": "Founded",
    "工商信息": "Company details",
    "成员与经历": "Members & experience",
    "精准选点": "Pick on map",
    "打开地图时使用": "Open maps with",
    "高德地图（默认）": "Amap (default)",
    "百度地图": "Baidu Maps",
    "Google 地图": "Google Maps",
    "地图定位": "Map & location",
    "关系图谱": "Relationship graph",
    "全局地图": "Global map",
    "主题颜色": "Theme color",
    "关于": "About",
    "版本": "Version",
    "模型": "Model",
    "数据出口": "Data export",
    "数据": "Data",
    "工作区": "Workspace",
    "笔记本": "Notebook",
    "笔记本名称": "Notebook name",
    "宿主文档": "Host document",
    "数据库块": "Database block",
    "插件不发送遥测。": "No telemetry is sent.",
    "一人一文档 + 原生数据库": "One person, one document + native database",
    "一人一篇文档，数据库同步": "One person, one document, synced to the database",
    "正在读取…": "Loading…",
    "正在打开 Mankeep…": "Opening Mankeep…",
    "开始录入第一个人": "Start with the first contact",
    "打开文档": "Open document",
    "打开联系人总表": "Open contacts database",
    "重新扫描工作区": "Rescan workspace",
    "立即修复": "Repair now",
    "从备份文档恢复": "Restore from backup",
    "导出 JSON 备份": "Export JSON backup",
    "导出全部 vCard": "Export all vCard",
    "导入 vCard": "Import vCard",
    "解析预览": "Parse preview",
    "开始导入": "Import",
    "全选结果": "Select all",
    "取消全选": "Clear selection",
    "跳过与现有联系人同名的卡片": "Skip cards with duplicate names",
    "支持 iOS、Google 通讯录等导出的 vCard 3.0/4.0，也会尽量兼容 2.1 的折行和编码。": "Supports vCard 3.0/4.0 from iOS and Google Contacts, with best-effort 2.1 folding and encoding.",
    "选择 .vcf 文件": "Choose a .vcf file",
    "或粘贴 vCard 文本": "Or paste vCard text",
    "处理中…": "Working…",
    "导入中…": "Importing…",
    "初始化 Mankeep 工作区": "Initialize Mankeep workspace",
    "体检并补建字段": "Check and rebuild fields",
    "保存并退出": "Save and exit",
    "放弃修改": "Discard changes",
    "继续编辑": "Keep editing",
    "退出": "Exit",
    "未设置本人": "Me not set",
    "标记「我」以后，关系图谱会把你放在中心，联系人列表也会出现「我」标记。": "Mark yourself to center the relationship graph and show a Me badge in contacts.",
    "资料保存在「联系人总表」数据库；互动记录保存在插件私有数据目录。删除联系人默认只解绑数据库行，人物文档会保留。": "Profile data lives in the contacts database; interactions live in plugin-private storage. Deleting a contact only unlinks the database row by default; the person document is kept.",
    "可选：填入高德 Web 服务 Key 后，地址查找会优先调用高德地理编码，门牌级定位更准确。Key 只保存在本地设置中。": "Optional: add an Amap Web Service Key to improve address lookup and door-level geocoding. The key stays in local settings.",
    "选择打开地址时使用的地图服务。高德 Key 仅用于插件内的地址解析和精准选点，不影响外链地图提供商。": "Choose the map service used for opening addresses. The Amap key is only used for in-plugin geocoding and point picking.",
    "选择界面的主色系，设置会随界面偏好一起保存。": "Choose the accent color. This preference is saved with the interface settings.",
    "当前组织（在读 / 在职）": "Current organization (studying / working)",
    "已毕业 / 离职（弱化）": "Graduated / left (muted)",
    "加入后默认按“在读 / 在职”建立经历，可在成员列表里补日期、角色和毕业 / 离职状态。": "New members start as studying/working; add dates, roles and graduation/leaving status in the member list.",
    "从联系人里选人加入这个组织，再补上时间、角色和状态。": "Select contacts to add to this organization, then fill in dates, roles and status.",
    "选择一个已建立的组织，然后补上角色、日期和状态。": "Choose an existing organization, then fill in role, dates and status.",
    "点击「精准选点」，在地图上找到公司位置后点击准确位置，自动保存 6 位经纬度。": "Click Pick on map, find the company on the map and click the exact spot to save six-decimal coordinates.",
    "可直接选择已有家庭地址；相同地址的联系人会共用一次选点坐标。": "Reuse an existing home address; contacts at the same address share one set of coordinates.",
    "同时删除人物文档（不可恢复）": "Also delete the person document (irreversible)",
    "删除组织": "Delete organization",
    "移出": "Remove",
    "移除": "Remove",
    "操作": "Actions",
    "查看全部结果 →": "View all results →",
    "反链来源": "Backlink sources",
    "没有可显示的来源文档。": "No source documents to show.",
    "每条反链都列出": "Every backlink is listed",
    "图谱已匿名化": "Graph anonymized",
    "主题": "Theme",
    "英文界面": "English interface",
    "语言": "Language",
    "界面语言": "Interface language",
    "中文": "Chinese",
    "English": "English",
    "已选择": "Selected",
    "当前显示": "Showing",
    "天前": "days ago",
    "天后": "days later",
    "今天": "Today",
    "周岁": "years old",
    "岁": "years old",
    "周年": "years",
    "已保存": "Saved",
    "保存 Key": "Save key",
    "高德 Web 服务 Key（可留空）": "Amap Web Service Key (optional)",
    "在高德开放平台申请「Web 服务」类型的 Key，填写后无需再手动选点即可按地址定位。": "Create a Web Service key on the Amap Open Platform to geocode addresses without picking points manually.",
    "未配置高德 Web 服务 Key：当前使用 OpenStreetMap / Photon 近似搜索。配置 Key 后可精确搜索高德 POI。": "No Amap key configured; using OpenStreetMap/Photon approximate search. Add a key for precise Amap POI search.",
};


Object.assign(PHRASES, {
    "复制诊断信息": "Copy diagnostics",
    "诊断信息已复制": "Diagnostics copied",
});
Object.assign(PHRASES, {
    "按名称": "By name",
    "最近添加": "Recently added",
    "正序": "Ascending",
    "倒序": "Descending",
    "组织排序": "Sort organizations",
    "排序方向": "Sort direction",
});
Object.assign(PHRASES, {
});
Object.assign(PHRASES, {
    "地图范围": "Map scope",
    "默认城区": "Default area",
    "未设置默认城区": "No default area",
    "地图页选择「默认城区」时只展示这个范围内的地址；可只选城市，也可继续选到区县。": "The Default area mode shows only addresses in this range. Choose a city, or narrow it to a district.",
});
Object.assign(PHRASES, {
    "粘贴经纬度：经度, 纬度": "Paste coordinates: longitude, latitude",
    "清除坐标": "Clear coordinates",
    "经纬度格式应为：经度, 纬度，例如 120.1898, 30.1964": "Coordinates must be longitude, latitude, e.g. 120.1898, 30.1964",
    "经纬度超出有效范围": "Coordinates are out of range",
    "可从高德地图右键复制「经度, 纬度」后直接粘贴；和精准选点二选一即可。": "Right-click in Amap to copy longitude, latitude, then paste here; use this or Pick on map.",
});
Object.assign(PHRASES, {
    "人脉管理": "CONTACTS",
});
Object.assign(PHRASES, {
    "全部联系人": "All contacts",
    "近 7 天互动": "Interacted in last 7 days",
    "近 30 天互动": "Interacted in last 30 days",
    "近 90 天互动": "Interacted in last 90 days",
    "从未互动": "Never interacted",
    "按最近互动筛选": "Filter by recent interaction",
});
Object.assign(PHRASES, {
    "联系人卡片": "Contact cards",
    "选择联系人卡片上展示的内容；姓名和头像是固定项。": "Choose what appears on contact cards; name and avatar are always shown.",
    "单位 / 职位": "Organization / role",
});
Object.assign(PHRASES, {
    "联系人照片": "Contact photo",
    "上传照片": "Upload photo",
    "更换照片": "Change photo",
    "移除照片": "Remove photo",
    "请选择图片文件": "Please choose an image file",
    "图片不能超过 8 MB": "Image must be under 8 MB",
    "读取图片失败": "Could not read the image",
    "无法识别这张图片": "Could not recognize this image",
    "无法处理图片": "Could not process the image",
});
Object.assign(PHRASES, {
    "用逗号分隔，例如：大学, 摄影": "Comma-separated, e.g. university, photography",
    "例如：大学, 摄影": "e.g. university, photography",
});
Object.assign(PHRASES, {
    "编辑联系人": "Edit contact",
    "新建联系人": "New contact",
    "月份和日期按农历解释；年份用于生日和年龄。": "Month and day are interpreted in the lunar calendar; the year is used for birthday and age.",
    "高德地图": "Amap",
    "百度地图": "Baidu Maps",
    "Google 地图": "Google Maps",
    "在高德地图中打开": "Open in Amap",
    "在百度地图中打开": "Open in Baidu Maps",
    "在Google 地图中打开": "Open in Google Maps",
    "例如：工程师": "e.g. Engineer",
    "用逗号分隔，例如：大学，摄影": "Comma-separated, e.g. university, photography",
    "例如：大学，摄影": "e.g. university, photography",
    "例如：宽裕 / 稳健 / 需留意": "e.g. comfortable / stable / watch",
    "例如：徒步、摄影、围棋、红酒": "e.g. hiking, photography, Go, wine",
    "例如：花生过敏、不吃辣、忌酒": "e.g. peanut allergy, no spicy food, no alcohol",
    "例如：沃尔沃 XC60": "e.g. Volvo XC60",
    "例如：浙A·12345": "e.g. ABC-1234",
    "例如：一起吃饭，聊了工作和近况…": "e.g. dinner together; talked about work and life…",
    "例如：第一次一起吃饭；准备礼物…": "e.g. first dinner together; prepare a gift…",
    "例如：北京市海淀区…（可选）": "e.g. Haidian, Beijing… (optional)",
    "例如：David / Wang Lei": "e.g. David / Wang Lei",
    "例如：张三": "e.g. John Smith",
    "例如：某某餐厅 / 咖啡店 / 公司会议室": "e.g. a restaurant / café / meeting room",
    "例如：示例科技 / 实验中学": "e.g. Example Tech / Experimental School",
    "例如：示例科技 / 某某大学 / 摄影协会": "e.g. Example Tech / Example University / Photo Club",
    "例如：借出旅行费用 / 送茶叶 / 帮忙搬家": "e.g. travel loan / tea gift / moving help",
    "例如：300": "e.g. 300",
    "例如：500": "e.g. 500",
    "例如：300 / 500": "e.g. 300 / 500",
});
Object.assign(PHRASES, {
    "未填写单位": "No organization",
    "未填写联系方式": "No contact details",
    "未填写单位和电话": "No organization or phone",
    "还没有记录": "No records yet",
    "未填写": "Not set",
    "未设置": "Not set",
});
Object.assign(PHRASES, {
    "未来30天内（含今天）": "Next 30 days (incl. today)",
    "过去30天有互动记录的联系人": "Contacts with interactions in the past 30 days",
    "人从未记录互动": "contacts with no recorded interactions",
    "结婚": "Marriage",
    "后天": "In 2 days",
    "单位 / 企业": "Company",
    "学校": "School",
    "政府": "Government",
    "团体": "Group",
    "在职": "Working",
    "离职": "Left",
    "毕业": "Graduated",
    "时间未填": "Dates not set",
    "至今": "Present",
    "一": "Mon",
    "二": "Tue",
    "三": "Wed",
    "四": "Thu",
    "五": "Fri",
    "六": "Sat",
    "日": "Sun",
});
Object.assign(PHRASES, {
    "数据库与字段正常": "Database and fields healthy",
    "重命名": "Rename",
    "备份到思源文档": "Backup to SiYuan document",
    "同步互动到个人文档": "Sync interactions to person documents",
});
Object.assign(PHRASES, {
    "+ 添加纪念日": "+ Add anniversary",
    "+ 添加组织经历": "+ Add organization",
    "+ 添加联系人": "+ Add contact",
    "+ 记一笔往来": "+ Add ledger entry",
    "Mankeep · 一个轻量的思源联系人管理插件。": "Mankeep · a lightweight contact manager for SiYuan.",
    "v0.59.0 · 本地优先": "v0.59.0 · local-first",
    "vCard 只含联系人资料。JSON 导出包含互动、纪念日、往来账单、组织档案和组织经历；联系人人物文档和数据库属于思源原生数据，不包含在 JSON 里。": "vCard contains contact profiles only. JSON includes interactions, anniversaries, ledgers, organization records and experience; person documents and the database are native SiYuan data and are not included.",
    "「联系人总表」+ 原生数据库": "Contacts database + native database",
    "一个人一篇文档，结构化资料放在思源原生数据库里。你仍然可以用搜索、双链和同步。": "One person, one document. Structured data lives in a native SiYuan database, while search, backlinks and sync still work.",
    "之后可从 vCard 导入，也可以从已有笔记收编（后续版本）。": "You can import a vCard later; collecting people from existing notes is planned.",
    "互动、纪念日、账单、组织档案/经历与 Logo 会自动镜像到「人脉数据备份」文档。即使清理了插件私有数据，只要联系人文档、联系人总表数据库和这份备份文档还在，重装后选择原笔记本初始化，再从这里恢复，业务数据可以完整找回。主题偏好不在备份中。": "Interactions, anniversaries, ledgers, organization records/experience and logos are mirrored to the Contacts Backup document. If plugin-private data is cleared, keeping person documents, the contacts database and that backup document lets you restore business data after reinstalling. Theme preferences are not included.",
    "仅保存在本地数据库。": "Stored only in the local database.",
    "以万元为单位，可留空。": "In ten-thousand yuan; optional.",
    "以我为中心": "Center on me",
    "使用此坐标": "Use these coordinates",
    "先为家庭或公司地址完成精准选点，保存后的坐标会集中显示在这里。": "Pick a precise home or office address first; saved coordinates will appear here.",
    "全部关系": "All relationships",
    "全部类型": "All types",
    "关系会写入数据库的双向 relation 字段，也会出现在关系图谱里。": "Relationships are written to the bidirectional relation field and shown in the graph.",
    "其他": "Other",
    "具体内容": "Details",
    "农历": "Lunar",
    "分组": "Group",
    "分组颜色": "Group colors",
    "切换中文 / English 界面。联系人姓名、地址、备注等用户数据不会被翻译。": "Switch between Chinese and English. Contact names, addresses and notes are never translated.",
    "可多选。多人聚餐、聚会等同一件事，会分别写入每个人的互动记录。": "Select multiple people; a shared event is written to each participant's interaction history.",
    "可选": "Optional",
    "可选，方便拜访、寄送或地图查找。": "Optional, useful for visits, delivery or map lookup.",
    "同名": "Same name",
    "和公司地址一样，可以在地图上精准选点，保存后家庭地址会保存坐标。": "Like office addresses, home addresses can be picked on the map and save coordinates.",
    "在「组织」页给联系人添加学校或单位经历，或在人物资料里添加相关人。": "Add school or company experience from Organizations, or connect related people in the profile.",
    "在人物详情里添加相识、结婚等纪念日，这里会提前提醒。": "Add anniversaries such as meeting or marriage in the profile; reminders appear here.",
    "在联系人详情填写家庭住址，或在组织里填写公司地址后，这里会按地址汇总显示。": "Fill in a home address in a contact or an office address in an organization to group them here.",
    "在联系人详情里记录一次见面、电话或消息，这里会显示最近联系过的人。": "Record a meeting, call or message to show recently contacted people here.",
    "填首次发生的日期，之后每年提醒": "Enter the first occurrence date; it repeats yearly.",
    "多久没联系算“该联系了”": "Days without contact before due",
    "天": "days",
    "姓名、电话、生日、分组、标签、关系等字段会自动建好。": "Fields for name, phone, birthday, group, tags and relationships are created automatically.",
    "学校、单位、政府、团体都放在这里。组织可以独立创建、编辑，再从联系人里记录带时间和状态的经历。": "Schools, companies, government bodies and groups live here. Create and edit organizations independently, then add dated experience from contacts.",
    "学校官网，可留空。": "School website; optional.",
    "实缴资本（万元）": "Paid-in capital (10k CNY)",
    "尚未生成坐标": "No coordinates yet",
    "工作区锚点、提醒节奏和数据出口。结构化资料始终在思源原生数据库里。": "Workspace anchors, reminder cadence and data export. Structured data stays in the native SiYuan database.",
    "已有同名笔记本会直接复用，不会覆盖里面的内容。": "An existing notebook with the same name is reused without overwriting its contents.",
    "已设置。取消后关系图谱恢复自由布局。": "Set. Clearing it restores free graph layout.",
    "建一个「Mankeep」笔记本": "Create a Mankeep notebook",
    "成立 / 注册时间": "Founded / registered",
    "所有联系人都已在这个组织里，或者还没有联系人。": "Every contact is already in this organization, or there are no contacts yet.",
    "把 Mankeep 放进思源": "Put Mankeep into SiYuan",
    "按组织": "By organization",
    "换个关键词，或切换地址类型。": "Try another keyword or address type.",
    "换个关键词，或切换组织类型。": "Try another keyword or organization type.",
    "控制首页“该联系了”和近期生日的窗口。只影响展示，不写数据库。": "Controls the due-contact and upcoming-birthday windows on Home. Display only; no database writes.",
    "提醒节奏": "Reminder cadence",
    "插件通过下面四个锚点找到「联系人总表」和数据库。不要手动删除它们。": "The plugin locates the contacts database through these four anchors. Do not delete them manually.",
    "搜索": "Search",
    "数据库": "Database",
    "最近联系": "Recently contacted",
    "未来30天": "Next 30 days",
    "本人": "Me",
    "本周": "This week",
    "本月": "This month",
    "没有匹配的联系人": "No matching contacts",
    "没有可添加的联系人": "No contacts available to add",
    "没有可选的联系人": "No contacts available",
    "注册资本（万元）": "Registered capital (10k CNY)",
    "消息": "Message",
    "点击组织节点可管理成员与日期": "Click an organization node to manage members and dates",
    "物品、人情可填估值；留空按 0 计": "Enter a value for items or favors; blank counts as 0",
    "生日提醒窗口": "Birthday reminder window",
    "用于关系图谱节点和紧凑卡片，可留空": "Used for graph nodes and compact cards; optional",
    "用于提醒自己，避免点错菜或送错礼。": "Private reminders to avoid ordering or gifting the wrong thing.",
    "礼物": "Gift",
    "纪念日": "Anniversary",
    "结束日期至今可留空": "End date can be left blank if ongoing",
    "给联系人补上生日后，这里会按公历或农历提醒你。": "Add birthdays to contacts; reminders follow the Gregorian or lunar calendar.",
    "编辑组织": "Edit organization",
    "编辑资料": "Edit profile",
    "网址": "Website",
    "见面": "Meeting",
    "见面地点": "Meeting location",
    "视频": "Video call",
    "记录相识、结婚、毕业等日子，首页会提前提醒。": "Record meeting, marriage, graduation and other dates; Home reminds you in advance.",
    "记录金钱、物品或人情，区分我欠对方和对方欠我。": "Track money, items or favors, in either direction.",
    "语音": "Voice call",
    "读取工作区设置与联系人数据库": "Reading workspace settings and contacts database",
    "过去30天": "Past 30 days",
    "还没有可预览的卡片": "No cards to preview",
    "连线较密，建议切换「以我为中心」或「按组织」查看，避免整图难以阅读。": "The graph is dense; switch to Center on me or By organization for a clearer view.",
});

/** 只对明确的动态格式做替换，避免把“人”“数据”等单字替换进用户文案。 */
const PATTERNS: Array<[RegExp, string]> = [
    [/^(\d+)\s*人$/, "$1 contacts"],
    [/^(\d+)\s*位联系人$/, "$1 contacts"],
    [/^(\d+)\s*个组织$/, "$1 organizations"],
    [/^(\d+)\s*个地址$/, "$1 addresses"],
    [/^(\d+)\s*条连线$/, "$1 links"],
    [/^(\d+)\s*\/\s*(\d+)\s*人$/, "$1 / $2 contacts"],
    [/^(\d+)\s*\/\s*(\d+)\s*个组织$/, "$1 / $2 organizations"],
    [/^(\d+)\s*段经历$/, "$1 experience entries"],
    [/^(\d+)\s*位当前$/, "$1 current"],
    [/^第\s*(\d+)\s*\/\s*(\d+)\s*页 · 每页\s*(\d+)\s*人$/, "Page $1 / $2 · $3 per page"],
    [/^已选择\s*(\d+)\s*人 · 当前显示\s*(\d+)\s*人$/, "Selected $1 · Showing $2"],
    [/^(\d+)\s*天后$/, "$1 days later"],
    [/^(\d+)\s*天前$/, "$1 days ago"],
    [/^(\d+)\s*岁$/, "$1 years old"],
    [/^(\d+)\s*人从未记录互动$/, "$1 contacts with no recorded interactions"],
    [/^(\d+)\s*人 · (\d+) 个组织 · (\d+) 条连线$/, "$1 people · $2 organizations · $3 links"],
    [/^(\d+)\s*周年$/, "$1 years"],
    [/^电话 · (.+)$/, "Phone · $1"],
    [/^微信 · (.+)$/, "WeChat · $1"],
    [/^邮箱 · (.+)$/, "Email · $1"],
    [/^生日 · 农历 (.+)$/, "Birthday · Lunar $1"],
    [/^生日 · (\d{1,2}) 月 (\d{1,2}) 日$/, "Birthday · $1/$2"],
    [/^生日 · (.+)$/, "Birthday · $1"],
    [/^(\d{1,2}) 月 (\d{1,2}) 日 · (.*)$/, "$1/$2 · $3"],
    [/^(\d{1,2}) 月 (\d{1,2}) 日$/, "$1/$2"],
    [/^(\d{1,2}) 月 (\d{1,2}) 日 · (.+)$/, "$1/$2 · $3"],
    [/^(\d{4}) 年 (\d{1,2}) 月$/, "$1/$2"],
    [/^农历 (.+)$/, "Lunar $1"],
    [/^已生成坐标：(.+)$/, "Coordinates: $1"],
    [/^已生成坐标: (.+)$/, "Coordinates: $1"],
    [/^View on 高德地图$/, "View on Amap"],
    [/^View on 百度地图$/, "View on Baidu Maps"],
    [/^View on Google 地图$/, "View on Google Maps"],
    [/^(高德地图|百度地图|Google 地图)查看$/, "View on $1"],
    [/^单位 \/ 企业 · (.+)$/, "Company · $1"],
    [/^学校 · (.+)$/, "School · $1"],
    [/^政府 · (.+)$/, "Government · $1"],
    [/^团体 · (.+)$/, "Group · $1"],
    [/(.*)时间未填(.*)/, "$1Dates not set$2"],
    [/(.*)至今$/, "$1Present"],
];

function translateCore(value: string): string {
    const text = value.trim();
    if (!text || !/[\u4e00-\u9fff]/.test(text)) return value;
    const home = text.match(/^(\d{1,2}) 月 (\d{1,2}) 日 · 周([一二三四五六日]) · (.+)$/);
    if (home) {
        const days: Record<string, string> = { 一: "Mon", 二: "Tue", 三: "Wed", 四: "Thu", 五: "Fri", 六: "Sat", 日: "Sun" };
        const suffix = "Birthdays, anniversaries, overdue contacts and recent interactions live here.";
        return value.replace(text, `${home[1]}/${home[2]} · ${days[home[3]]} · ${suffix}`);
    }
    const month = text.match(/^(\d{4}) 年 (\d{1,2}) 月$/);
    if (month) return value.replace(text, `${month[1]}/${month[2]}`);
    const exact = PHRASES[text];
    if (exact) return value.replace(text, exact);
    for (const [pattern, replacement] of PATTERNS) {
        if (pattern.test(text)) return value.replace(text, text.replace(pattern, replacement));
    }
    return value;
}

function shouldSkip(node: Node): boolean {
    const el = node.nodeType === Node.ELEMENT_NODE ? node as Element : node.parentElement;
    if (!el) return false;
    if (el.closest("script,style,code,pre,input,textarea") || (el as HTMLElement).isContentEditable) return true;
    return Boolean(el.closest(SKIP_SELECTOR));
}

function shouldSkipAttrs(el: Element): boolean {
    if (el.closest("script,style,code,pre") || (el as HTMLElement).isContentEditable) return true;
    return Boolean(el.closest(SKIP_SELECTOR));
}

function translateTextNode(node: Text) {
    if (shouldSkip(node)) return;
    if (current === "zh") {
        const original = textOriginals.get(node);
        if (original !== undefined && node.textContent !== original) node.textContent = original;
        return;
    }
    const value = node.textContent ?? "";
    if (!/[\u4e00-\u9fff]/.test(value)) return;
    if (!textOriginals.has(node)) textOriginals.set(node, value);
    const next = translateCore(value);
    if (next !== value) node.textContent = next;
}

function translateElementAttrs(el: Element) {
    if (shouldSkipAttrs(el)) return;
    let saved = attrOriginals.get(el);
    if (!saved) { saved = {}; attrOriginals.set(el, saved); }
    for (const attr of ATTRS) {
        const value = el.getAttribute(attr);
        if (value === null) continue;
        if (current === "zh") {
            if (saved[attr] !== undefined && value !== saved[attr]) el.setAttribute(attr, saved[attr]);
            continue;
        }
        if (!/[\u4e00-\u9fff]/.test(value)) continue;
        if (saved[attr] === undefined) saved[attr] = value;
        const next = translateCore(value);
        if (next !== value) el.setAttribute(attr, next);
    }
}

function walk(root: ParentNode) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let node: Node | null;
    while ((node = walker.nextNode())) translateTextNode(node as Text);
    root.querySelectorAll?.("*").forEach((el) => translateElementAttrs(el));
    if (root instanceof Element) translateElementAttrs(root);
}

function translateAll() {
    const root = document.querySelector(".rm-root");
    if (!root) return;
    if (current === "zh") {
        // 先还原，再让正常中文渲染继续。
        if (observer) observer.disconnect();
        walk(root);
        if (observer) observer.observe(root, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
        return;
    }
    walk(root);
}

export function setLanguage(language: Language): void {
    current = language;
    const root = document.querySelector(".rm-root");
    if (!root) return;
    if (!observer) {
        observer = new MutationObserver((mutations) => {
            if (current !== "en") return;
            for (const mutation of mutations) {
                if (mutation.type === "characterData") translateTextNode(mutation.target as Text);
                else if (mutation.type === "attributes") translateElementAttrs(mutation.target as Element);
                else mutation.addedNodes.forEach((node) => {
                    if (node.nodeType === Node.TEXT_NODE) translateTextNode(node as Text);
                    else if (node instanceof Element) walk(node);
                });
            }
        });
        observer.observe(root, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
    }
    translateAll();
}

export function getLanguage(): Language {
    return current;
}

<script lang="ts">
    import type { Contact, InteractionStore } from "../../types";
    import Avatar from "../components/Avatar.svelte";
    import Select from "../components/Select.svelte";
    import { birthdayText } from "../../domain/birthday";
    import { todayString } from "../../domain/format";
    import { loadBacklinkDetails, type BacklinkDetail } from "../../services/backlinks";
    import type { ContactCardFields } from "../../services/data";

    export let contacts: Contact[] = [];
    export let interactions: InteractionStore = { version: 1, events: [] };
    export let total = 0;
    export let query = "";
    export let group = "";
    export let groups: string[] = [];
    export let layout: "cards" | "table" = "cards";
    export let backlinkCounts: Record<string, number> = {};
    export let cardFields: ContactCardFields = { org: true, phone: true, wechat: true, email: true, birthday: true, tags: true, group: true };
    export let sortMode: "name" | "recent" | "birthday" = "name";
    export let sortDirection: "asc" | "desc" = "asc";
    export let selectedItemId = "";
    export let selfDocId = "";
    export let onGroupChange: (value: string) => void = () => {};
    export let onSortChange: (value: "name" | "recent" | "birthday") => void = () => {};
    export let onSortDirectionChange: (value: "asc" | "desc") => void = () => {};
    export let onLayoutChange: (value: "cards" | "table") => void = () => {};
    export let onOpen: (contact: Contact) => void = () => {};
    export let onOpenDoc: (docId: string) => void = () => {};
    export let onBacklinkInteraction: (contact: Contact, detail: BacklinkDetail) => void = () => {};
    export let onAdd: () => void = () => {};
    export let onEdit: (contact: Contact) => void = () => {};
    export let onDelete: (contact: Contact) => void = () => {};
    export let onClearFilters: () => void = () => {};

    let recentFilter: "all" | "7" | "30" | "90" | "never" = "all";
    $: filtered = Boolean(query.trim() || group || recentFilter !== "all");

    const PAGE_SIZE = 40;
    let page = 0;
    let lastSignature = "";
    let backlinkContact: Contact | null = null;
    let backlinkRows: BacklinkDetail[] = [];
    let backlinkBusy = false;
    $: groupChoices = [{ value: "", label: "全部分组" }, ...groups.map((item) => ({ value: item, label: item }))];
    const recentChoices = [
        { value: "all", label: "全部联系人" },
        { value: "7", label: "近 7 天互动" },
        { value: "30", label: "近 30 天互动" },
        { value: "90", label: "近 90 天互动" },
        { value: "never", label: "从未互动" },
    ];
    const sortChoices = [
        { value: "name", label: "按姓名" },
        { value: "recent", label: "最近更新" },
        { value: "birthday", label: "按下次生日" },
    ];

    async function openBacklinks(contact: Contact) {
        backlinkContact = contact;
        backlinkRows = [];
        backlinkBusy = true;
        try {
            backlinkRows = await loadBacklinkDetails(contact.docId);
        } finally {
            backlinkBusy = false;
        }
    }

    $: latestByDoc = (() => {
        const map = new Map<string, string>();
        for (const event of interactions.events) {
            if (!map.has(event.docId) || (map.get(event.docId) ?? "") < event.date) map.set(event.docId, event.date);
        }
        return map;
    })();
    $: cutoff = (days: number) => {
        const d = new Date(todayString());
        d.setDate(d.getDate() - (days - 1));
        const pad = (value: number) => String(value).padStart(2, "0");
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    };
    $: recentContacts = contacts.filter((contact) => {
        if (recentFilter === "all") return true;
        const latest = latestByDoc.get(contact.docId) ?? "";
        if (recentFilter === "never") return !latest;
        return Boolean(latest && latest >= cutoff(Number(recentFilter)));
    });
    $: pageCount = Math.max(1, Math.ceil(recentContacts.length / PAGE_SIZE));
    $: pageContacts = recentContacts.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
    $: {
        const signature = `${recentContacts.length}|${query}|${group}|${sortMode}|${sortDirection}|${layout}|${recentFilter}`;
        if (signature !== lastSignature) {
            lastSignature = signature;
            page = 0;
        }
    }
    $: if (page > pageCount - 1) page = Math.max(0, pageCount - 1);
</script>

<div class="rm-page">
    <div class="rm-toolbar">
        <Select value={group} options={groupChoices} ariaLabel="按分组筛选" onchange={onGroupChange} />
        <Select value={recentFilter} options={recentChoices} ariaLabel="按最近互动筛选" onchange={(next) => (recentFilter = next as "all" | "7" | "30" | "90" | "never")} />

        <Select value={sortMode} options={sortChoices} ariaLabel="排序" onchange={(next) => onSortChange(next as "name" | "recent" | "birthday")} />

        <div class="rm-segmented" aria-label="排序方向">
            <button type="button" class:active={sortDirection === "asc"} on:click={() => onSortDirectionChange("asc")}>正序</button>
            <button type="button" class:active={sortDirection === "desc"} on:click={() => onSortDirectionChange("desc")}>倒序</button>
        </div>

        <div class="rm-segmented" aria-label="视图">
            <button type="button" class={layout === "cards" ? "active" : ""} on:click={() => onLayoutChange("cards")}>卡片</button>
            <button type="button" class={layout === "table" ? "active" : ""} on:click={() => onLayoutChange("table")}>表格</button>
        </div>


        <div class="rm-topbar-spacer"></div>
        <span class="rm-hint">{recentContacts.length} / {total} 人</span>
    </div>

    {#if recentContacts.length === 0}
        <div class="rm-empty">
            <div class="rm-empty-mark">
                <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/></svg>
            </div>
            <strong>{filtered ? "没有匹配的人" : "还没有联系人"}</strong>
            <p>{filtered ? "换个关键词或清空筛选试试。" : "新建第一个人，或从 vCard 导入通讯录。一人一篇文档，资料会同步到原生数据库。"}</p>
            {#if !filtered}
                <button class="rm-btn rm-btn-primary" type="button" on:click={onAdd} style="margin-top:10px">新建联系人</button>
            {:else}
                <button class="rm-btn" type="button" on:click={() => { recentFilter = "all"; onClearFilters(); }} style="margin-top:10px">清空搜索与筛选</button>
            {/if}
        </div>
    {:else if layout === "table"}
        <div class="rm-table-wrap">
            <table class="rm-table">
                <thead>
                    <tr>
                        <th>姓名</th>
                        <th>分组</th>
                        <th>电话</th>
                        <th>生日</th>
                        <th>单位</th>
                        <th style="text-align:right">操作</th>
                    </tr>
                </thead>
                <tbody>
                    {#each pageContacts as contact (contact.itemId)}
                        <tr role="button" tabindex="0" class={selectedItemId === contact.itemId ? "selected" : ""} on:click={() => onOpen(contact)} on:keydown={(event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onOpen(contact); } }}>
                            <td>
                                <div class="rm-cell-name">
                                    <Avatar name={contact.name} group={contact.group} photo={contact.photo} size="sm" />
                                    {contact.name}
                                    {#if backlinkCounts[contact.docId] > 0}<button class="rm-backlink-badge" type="button" title={`${backlinkCounts[contact.docId]} 条反链，点击查看`} on:click|stopPropagation={() => openBacklinks(contact)}>↗ {backlinkCounts[contact.docId]}</button>{/if}
                                    {#if contact.docId === selfDocId}<span class="rm-chip primary">我</span>{/if}
                                </div>
                            </td>
                            <td>{#if contact.group}<span class="rm-chip primary">{contact.group}</span>{:else}<span class="rm-hint">—</span>{/if}</td>
                            <td class="rm-cell-muted">{contact.phone || "—"}</td>
                            <td class="rm-cell-muted">{contact.birthday ? birthdayText(contact) : "—"}</td>
                            <td class="rm-cell-muted">{contact.org || "—"}</td>
                            <td>
                                <div class="rm-row-actions">
                                    <button class="rm-btn rm-btn-sm" type="button" on:click|stopPropagation={() => onEdit(contact)}>编辑</button>
                                    <button class="rm-btn rm-btn-sm rm-btn-danger" type="button" on:click|stopPropagation={() => onDelete(contact)}>删除</button>
                                </div>
                            </td>
                        </tr>
                    {/each}
                </tbody>
            </table>
        </div>
    {:else}
        <div class="rm-grid">
            {#each pageContacts as contact (contact.itemId)}
                <div class="rm-person-card {selectedItemId === contact.itemId ? 'selected' : ''}" role="button" tabindex="0" on:click={() => onOpen(contact)} on:keydown={(event) => event.key === "Enter" && onOpen(contact)}>
                    <div class="rm-person-top">
                        <Avatar name={contact.name} group={contact.group} photo={contact.photo} />
                        <div style="min-width:0;flex:1">
                            <div class="rm-person-name">{contact.name}{#if backlinkCounts[contact.docId] > 0}<button class="rm-backlink-badge" type="button" title={`${backlinkCounts[contact.docId]} 条反链，点击查看`} on:click|stopPropagation={() => openBacklinks(contact)}>↗ {backlinkCounts[contact.docId]}</button>{/if}{#if contact.docId === selfDocId}<span class="rm-chip primary" style="margin-left:6px">我</span>{/if}</div>
                            {#if cardFields.org}
                                <div class="rm-person-org">
                                    {[contact.org, contact.title].filter(Boolean).join(" · ") || "未填写单位"}
                                </div>
                            {/if}
                        </div>
                        {#if cardFields.group && contact.group}
                            <span class="rm-chip primary">{contact.group}</span>
                        {/if}
                    </div>
                    <div class="rm-person-info">
                        {#if cardFields.phone && contact.phone}<span>电话 · {contact.phone}</span>{/if}
                        {#if cardFields.wechat && contact.wechat}<span>微信 · {contact.wechat}</span>{/if}
                        {#if cardFields.email && contact.email}<span>邮箱 · {contact.email}</span>{/if}
                        {#if cardFields.birthday && contact.birthday}<span>生日 · {birthdayText(contact)}</span>{/if}
                        {#if cardFields.phone && cardFields.wechat && cardFields.email && cardFields.birthday && !contact.phone && !contact.wechat && !contact.email && !contact.birthday}<span>还没有联系方式</span>{/if}
                    </div>
                    <div class="rm-person-foot">
                        <div class="rm-chips">
                            {#if cardFields.tags}
                            {#each contact.tags.slice(0, 2) as tag}
                                <span class="rm-chip">{tag}</span>
                            {/each}
                            {#if contact.tags.length > 2}<span class="rm-chip">+{contact.tags.length - 2}</span>{/if}
                            {/if}
                        </div>
                        <div class="rm-row-actions">
                            <button class="rm-btn rm-btn-sm" type="button" on:click|stopPropagation={() => onEdit(contact)}>编辑</button>
                        </div>
                    </div>
                </div>
            {/each}
        </div>
    {/if}

    {#if recentContacts.length > PAGE_SIZE}
        <div class="rm-pagination">
            <span class="rm-hint">第 {page + 1} / {pageCount} 页 · 每页 {PAGE_SIZE} 人</span>
            <div class="rm-pagination-actions">
                <button class="rm-btn rm-btn-sm" type="button" disabled={page === 0} on:click={() => (page -= 1)}>上一页</button>
                <button class="rm-btn rm-btn-sm" type="button" disabled={page >= pageCount - 1} on:click={() => (page += 1)}>下一页</button>
            </div>
        </div>
    {/if}

    {#if backlinkContact}
        <div class="rm-modal-backdrop rm-backlink-backdrop" role="presentation" on:click={() => (backlinkContact = null)}>
            <div class="rm-modal" role="dialog" tabindex="-1" aria-modal="true" aria-label="反链来源" on:click|stopPropagation on:keydown|stopPropagation>
                <div class="rm-modal-head">
                    <div>
                        <h2>反链来源</h2>
                        <span class="rm-sub">{backlinkContact.name} · {backlinkCounts[backlinkContact.docId] ?? 0} 条</span>
                    </div>
                    <button class="rm-icon-btn" type="button" aria-label="关闭" on:click={() => (backlinkContact = null)}>×</button>
                </div>
                <div class="rm-modal-body">
                    {#if backlinkBusy}
                        <p class="rm-hint">正在读取…</p>
                    {:else if backlinkRows.length === 0}
                        <p class="rm-hint">没有可显示的来源文档。</p>
                    {:else}
                        <div class="rm-backlink-list">
                            {#each backlinkRows as row (row.refId)}
                                <div class="rm-backlink-row" role="button" tabindex="0" on:click={() => { onOpenDoc(row.sourceDocId); backlinkContact = null; }} on:keydown={(event) => { if (event.key === "Enter") { onOpenDoc(row.sourceDocId); backlinkContact = null; } }}>
                                    <div class="rm-backlink-row-text">
                                        <strong>{row.sourceTitle}</strong>
                                        {#if row.sourceText}<span>{row.sourceText}</span>{:else}<span>来源块 {row.sourceBlockId}</span>{/if}
                                    </div>
                                    <button class="rm-btn rm-btn-sm rm-backlink-action" type="button" on:click|stopPropagation={() => { const contact = backlinkContact; if (!contact) return; backlinkContact = null; onBacklinkInteraction(contact, row); }}>加入互动</button>
                                </div>
                            {/each}
                        </div>
                    {/if}
                </div>
            </div>
        </div>
    {/if}
</div>
<script lang="ts">
    import type { AnniversaryInfo, Contact, Interaction, InteractionKind, LedgerEntry, OrgMembership, Organization } from "../../types";
    import Avatar from "./Avatar.svelte";
    import Select from "./Select.svelte";
    import { birthdayText, nextBirthday } from "../../domain/birthday";
    import { formatDateCN, formatDateFullCN, relativeDays, todayString, weekdayCN } from "../../domain/format";
    import { kindLabel } from "../../services/interactions";
    import { isActiveStatus, membershipDateText, orgKindLabel, orgStatusLabel } from "../../services/organizations";
    import { formatAmount, ledgerCategoryLabel, ledgerDirectionLabel, ledgerTotals } from "../../services/ledger";
    import { mapMarkerUrl, mapProviderLabel, mapSearchUrl } from "../../services/geocode";
    import type { MapProvider } from "../../services/data";
    import { MapPin } from "@lucide/svelte";

    export let contact: Contact;
    export let contacts: Contact[] = [];
    export let organizations: Organization[] = [];
    export let memberships: OrgMembership[] = [];
    export let interactions: Interaction[] = [];
    export let onClose: () => void = () => {};
    export let onEdit: (contact: Contact) => void = () => {};
    export let onDelete: (contact: Contact, deleteDocument: boolean) => void = () => {};
    export let onOpenDoc: (contact: Contact) => void = () => {};
    export let onAddInteraction: (date: string, kind: InteractionKind, note: string, location: string) => void = () => {};
    export let onEditInteraction: (id: string, date: string, kind: InteractionKind, note: string, location: string) => void = () => {};
    export let interactionParticipants: Record<string, Contact[]> = {};
    export let onRemoveInteraction: (id: string) => void = () => {};
    export let onOpenRelated: (contact: Contact) => void = () => {};
    export let onOpenOrg: (org: Organization) => void = () => {};
    export let onAddExperience: () => void = () => {};
    export let anniversaries: AnniversaryInfo[] = [];
    export let ledger: LedgerEntry[] = [];
    export let onAddAnniversary: () => void = () => {};
    export let onEditAnniversary: (anniversary: AnniversaryInfo) => void = () => {};
    export let onDeleteAnniversary: (anniversary: AnniversaryInfo) => void = () => {};
    export let onAddLedger: () => void = () => {};
    export let onEditLedger: (entry: LedgerEntry) => void = () => {};
    export let onDeleteLedger: (entry: LedgerEntry) => void = () => {};
    export let onToggleLedger: (entry: LedgerEntry) => void = () => {};
    export let isSelf = false;
    export let mapProvider: MapProvider = "amap";

    let deleteDocument = false;
    let activeTab: "profile" | "activity" = "profile";
    let lastContactId = contact.docId;
    let bodyElement: HTMLDivElement | null = null;
    let showInteractionForm = false;
    const interactionKindChoices = [
        { value: "meeting", label: "见面" }, { value: "call", label: "电话" }, { value: "voice", label: "语音" },
        { value: "video", label: "视频" }, { value: "message", label: "消息" }, { value: "gift", label: "礼物" }, { value: "other", label: "其他" },
    ];
    let interactionDate = todayString();
    let interactionKind: InteractionKind = "meeting";
    let interactionNote = "";
    let interactionLocation = "";
    let editingInteractionId = "";
    let editInteractionDate = "";
    let editInteractionKind: InteractionKind = "meeting";
    let editInteractionNote = "";
    let editInteractionLocation = "";

    $: related = contact.relatedItemIds
        .map((itemId) => contacts.find((item) => item.itemId === itemId))
        .filter((item): item is Contact => Boolean(item));
    $: next = nextBirthday(contact);
    $: latest = interactions[0];
    $: ledgerSummary = ledgerTotals(ledger);
    $: homeMapUrl = typeof contact.homeLng === "number" && typeof contact.homeLat === "number" && contact.homeMapAddress === contact.address.trim()
        ? mapMarkerUrl(mapProvider, { lng: contact.homeLng, lat: contact.homeLat })
        : mapSearchUrl(mapProvider, contact.address || "");
    $: orgById = new Map(organizations.map((org) => [org.id, org]));
    $: experience = memberships
        .filter((membership) => orgById.has(membership.orgId))
        .sort((a, b) => (isActiveStatus(a.status) === isActiveStatus(b.status) ? (b.startDate || "").localeCompare(a.startDate || "") : isActiveStatus(a.status) ? -1 : 1));

    $: if (contact.docId !== lastContactId) {
        lastContactId = contact.docId;
        activeTab = "profile";
    }

    function switchTab(next: "profile" | "activity") {
        activeTab = next;
        if (bodyElement) bodyElement.scrollTop = 0;
    }

    function onKeydown(event: KeyboardEvent) {
        if (event.key === "Escape") onClose();
    }

    function submitInteraction() {
        onAddInteraction(interactionDate, interactionKind, interactionNote, interactionKind === "meeting" ? interactionLocation.trim() : "");
        interactionNote = "";
        interactionLocation = "";
        showInteractionForm = false;
    }

    function startEditInteraction(item: Interaction) {
        editingInteractionId = item.id;
        editInteractionDate = item.date;
        editInteractionKind = item.kind;
        editInteractionNote = item.note;
        editInteractionLocation = item.location ?? "";
        showInteractionForm = false;
    }

    function submitInteractionEdit() {
        if (!editingInteractionId) return;
        onEditInteraction(editingInteractionId, editInteractionDate, editInteractionKind, editInteractionNote, editInteractionKind === "meeting" ? editInteractionLocation.trim() : "");
        editingInteractionId = "";
    }
</script>

<svelte:window on:keydown={onKeydown} />

<div class="rm-backdrop" role="presentation" on:click|self={onClose}>
    <div class="rm-drawer person-drawer" role="dialog" aria-modal="true" aria-label={`${contact.name} 的资料`}>
        <header class="rm-drawer-head">
            <Avatar name={contact.name} group={contact.group} photo={contact.photo} size="lg" />
            <div class="rm-drawer-title">
                <h2>{contact.name}{#if contact.englishName}<span class="rm-detail-english">{contact.englishName}</span>{/if}{#if isSelf}<span class="rm-chip primary" style="margin-left:8px;vertical-align:middle">我</span>{/if}</h2>
                <div class="rm-sub">
                    {[contact.group, contact.org, contact.title].filter(Boolean).join(" · ") || "未分组"}
                </div>
                {#if contact.tags.length}
                    <div class="rm-chips" style="margin-top:6px">
                        {#each contact.tags as tag}
                            <span class="rm-chip">{tag}</span>
                        {/each}
                    </div>
                {/if}
            </div>
            <button class="rm-icon-btn" type="button" aria-label="关闭" on:click={onClose}>
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>
            </button>
        </header>

        <div class="rm-drawer-body" bind:this={bodyElement}>
            <div class="rm-detail-tabs" role="tablist" aria-label="联系人详情分页">
                <button class:active={activeTab === "profile"} type="button" role="tab" aria-selected={activeTab === "profile"} on:click={() => switchTab("profile")}>资料</button>
                <button class:active={activeTab === "activity"} type="button" role="tab" aria-selected={activeTab === "activity"} on:click={() => switchTab("activity")}>互动与往来 <span class="rm-tab-count">{interactions.length + ledger.length}</span></button>
            </div>
            {#if activeTab === "profile"}
            <section class="rm-detail-section">
                <h3>资料</h3>
                <dl class="rm-detail-grid">
                    <dt>电话</dt>
                    <dd>
                        {#if contact.phone}
                            <a class="rm-contact-link" href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`} title="拨打电话">{contact.phone}</a>
                        {:else}—{/if}
                    </dd>
                    <dt>邮箱</dt>
                    <dd>
                        {#if contact.email}
                            <a class="rm-contact-link" href={`mailto:${contact.email}`} title="发送邮件">{contact.email}</a>
                        {:else}—{/if}
                    </dd>
                    <dt>微信</dt><dd>{contact.wechat || "—"}</dd>
                    <dt>单位</dt><dd>{[contact.org, contact.title].filter(Boolean).join(" · ") || "—"}</dd>
                    <dt>与我的关系</dt><dd>{contact.relationship || "—"}</dd>
                    <dt>籍贯</dt><dd>{contact.nativePlace || "—"}</dd>
                    <dt>所在城市</dt><dd>{contact.city || "—"}</dd>
                    <dt>家庭住址</dt>
                    <dd>
                        {#if contact.address}
                            <a class="rm-detail-address-inline" href={homeMapUrl} target="_blank" rel="noopener noreferrer" title={`在${mapProviderLabel(mapProvider)}中打开`}>
                                <MapPin size={13} strokeWidth={1.8} />{contact.address}
                            </a>
                        {:else}—{/if}
                    </dd>
                    <dt>兴趣爱好</dt><dd>{contact.hobbies || "—"}</dd>
                    <dt>财务状况</dt><dd>{contact.financial || "—"}</dd>
                    <dt>车辆</dt><dd>{[contact.carBrand, contact.carPlate].filter(Boolean).join(" · ") || "—"}</dd>
                    <dt>禁忌 / 过敏</dt><dd>{contact.taboos || "—"}</dd>
                    <dt>生日</dt>
                    <dd>
                        {#if contact.birthday}
                            {birthdayText(contact)}
                            {#if next}
                                <span class="rm-chip primary" style="margin-left:6px">{relativeDays(next.days)}</span>
                            {/if}
                        {:else}
                            —
                        {/if}
                    </dd>
                    <dt>相关人</dt>
                    <dd>
                        {#if related.length}
                            <div class="rm-chips">
                                {#each related as person (person.itemId)}
                                    <button type="button" class="rm-chip primary" style="border:0;cursor:pointer" on:click={() => onOpenRelated(person)}>{person.name}</button>
                                {/each}
                            </div>
                        {:else}
                            —
                        {/if}
                    </dd>
                    <dt>最近联系</dt>
                    <dd>{#if latest}{formatDateFullCN(latest.date)} · {kindLabel(latest.kind)}{:else}还没有记录{/if}</dd>
                </dl>
            </section>

            <section class="rm-detail-section">
                <div class="rm-section-head">
                    <h3 style="margin:0">组织经历</h3>
                    {#if organizations.length}
                        <button class="rm-link" type="button" on:click={onAddExperience}>+ 添加组织经历</button>
                    {/if}
                </div>
                {#if experience.length}
                    <div class="rm-list">
                        {#each experience as item (item.id)}
                            {@const org = orgById.get(item.orgId)}
                            {#if org}
                                <div class="rm-list-row" style="cursor:pointer" role="button" tabindex="0" on:click={() => onOpenOrg(org)} on:keydown={(event) => event.key === "Enter" && onOpenOrg(org)}>
                                    {#if org.logo}<img class="rm-org-logo sm" src={org.logo} alt="" />{:else}<div class="rm-org-mark sm">{org.name.slice(0, 1)}</div>{/if}
                                    <div class="rm-list-main">
                                        <div class="rm-list-name">
                                            {org.name}
                                            <span class="rm-chip {isActiveStatus(item.status) ? 'ok' : 'muted'}">{orgStatusLabel(org.kind, item.status)}</span>
                                        </div>
                                        <div class="rm-list-sub">{[orgKindLabel(org.kind), item.role, item.position, membershipDateText(item)].filter(Boolean).join(" · ")}</div>
                                    </div>
                                </div>
                            {/if}
                        {/each}
                    </div>
                {:else if contact.org}
                    <div class="rm-chips"><span class="rm-chip">{contact.org}</span></div>
                    <div class="rm-hint" style="margin-top:6px">还没有组织经历，去「组织」页补充时间、状态和角色。</div>
                {:else}
                    <div class="rm-hint">还没有组织经历。去「组织」页把这个人加入学校或单位。</div>
                {/if}
            </section>

            <section class="rm-detail-section">
                <div class="rm-section-head">
                    <h3 style="margin:0">纪念日</h3>
                    <button class="rm-link" type="button" on:click={onAddAnniversary}>+ 添加纪念日</button>
                </div>
                {#if anniversaries.length}
                    <div class="rm-list">
                        {#each anniversaries as item (item.anniversary.id)}
                            <div class="rm-list-row" style="cursor:default;align-items:flex-start">
                                <div class="rm-list-main">
                                    <div class="rm-list-name">
                                        {item.anniversary.title}
                                        <span class="rm-chip primary">{formatDateCN(item.nextDate)} · {relativeDays(item.days)}</span>
                                        {#if item.years > 0}<span class="rm-chip">{item.years} 周年</span>{/if}
                                    </div>
                                    <div class="rm-list-sub">
                                        {formatDateFullCN(item.anniversary.date)}{item.anniversary.note ? ` · ${item.anniversary.note}` : ""}
                                    </div>
                                </div>
                                <div class="rm-row-actions" style="opacity:1">
                                    <button class="rm-btn rm-btn-sm" type="button" on:click={() => onEditAnniversary(item)}>编辑</button>
                                    <button class="rm-btn rm-btn-sm rm-btn-danger" type="button" on:click={() => onDeleteAnniversary(item)}>删除</button>
                                </div>
                            </div>
                        {/each}
                    </div>
                {:else}
                    <div class="rm-empty" style="padding:24px">
                        <div class="rm-empty-mark">◌</div>
                        <strong>还没有纪念日</strong>
                        <p>记录相识、结婚、毕业等日子，首页会提前提醒。</p>
                    </div>
                {/if}
            </section>

            {#if contact.note}
                <section class="rm-detail-section">
                    <h3>备注</h3>
                    <div class="rm-note-text">{contact.note}</div>
                </section>
            {/if}

            <section class="rm-detail-section">
                <h3>数据</h3>
                <p class="rm-hint" style="margin:0 0 8px">资料保存在「联系人总表」数据库；互动记录保存在插件私有数据目录。删除联系人默认只解绑数据库行，人物文档会保留。</p>
                <label class="rm-check">
                    <input type="checkbox" bind:checked={deleteDocument} />
                    同时删除人物文档（不可恢复）
                </label>
            </section>
            {:else}
            <section class="rm-detail-section">
                <div class="rm-section-head">
                    <h3 style="margin:0">互动记录</h3>
                    <button class="rm-link" type="button" on:click={() => { showInteractionForm = !showInteractionForm; interactionDate = todayString(); }}>
                        {showInteractionForm ? "收起" : "+ 记一笔"}
                    </button>
                </div>

                {#if showInteractionForm}
                    <div class="rm-interaction-form">
                        <input class="rm-input" type="date" bind:value={interactionDate} />
                        <Select value={interactionKind} options={interactionKindChoices} ariaLabel="互动类型" onchange={(next) => (interactionKind = next as InteractionKind)} />
                        <button class="rm-btn rm-btn-primary" type="button" on:click={submitInteraction}>保存</button>
                        {#if interactionKind === "meeting"}
                            <input class="rm-input" bind:value={interactionLocation} placeholder="见面地点 / 地址" />
                        {/if}
                        <textarea class="rm-textarea" bind:value={interactionNote} placeholder="聊了什么？下次可以接着聊什么？"></textarea>
                    </div>
                {/if}

                {#if interactions.length}
                    <ul class="rm-timeline" style="margin-top:12px">
                        {#each interactions as item (item.id)}
                            <li class="rm-timeline-item">
                                <div class="rm-timeline-date">
                                    <span>{formatDateFullCN(item.date)}</span>
                                    <span>{weekdayCN(item.date)}</span>
                                    <span class="rm-chip">{kindLabel(item.kind)}</span>
                                    <button class="rm-btn rm-btn-ghost rm-btn-sm" type="button" style="margin-left:auto" on:click={() => startEditInteraction(item)}>编辑</button>
                                    <button class="rm-btn rm-btn-ghost rm-btn-sm" type="button" on:click={() => onRemoveInteraction(item.id)}>删除</button>
                                </div>
                                {#if editingInteractionId === item.id}
                                    <div class="rm-interaction-form">
                                        <input class="rm-input" type="date" bind:value={editInteractionDate} />
                                        <Select value={editInteractionKind} options={interactionKindChoices} ariaLabel="互动类型" onchange={(next) => (editInteractionKind = next as InteractionKind)} />
                                        {#if editInteractionKind === "meeting"}
                                            <input class="rm-input" bind:value={editInteractionLocation} placeholder="见面地点 / 地址" />
                                        {/if}
                                        <div class="rm-interaction-actions">
                                            <button class="rm-btn rm-btn-primary rm-btn-sm" type="button" on:click={submitInteractionEdit}>保存</button>
                                            <button class="rm-btn rm-btn-ghost rm-btn-sm" type="button" on:click={() => (editingInteractionId = "")}>取消</button>
                                        </div>
                                        <textarea class="rm-textarea" bind:value={editInteractionNote} placeholder="补充或修改互动内容…"></textarea>
                                    </div>
                                {:else if item.note}
                                    <div class="rm-timeline-note">{item.note}</div>
                                {/if}
                                {#if item.location}
                                    <div class="rm-timeline-location">地点 · {item.location}</div>
                                {/if}
                                {#if interactionParticipants[item.id]?.length}
                                    <div class="rm-timeline-participants">
                                        同行：
                                        {#each interactionParticipants[item.id] as participant (participant.docId)}
                                            <button class="rm-link" type="button" on:click={() => onOpenRelated(participant)}>{participant.name}</button>
                                        {/each}
                                    </div>
                                {/if}
                            </li>
                        {/each}
                    </ul>
                {:else}
                    <div class="rm-hint" style="margin-top:8px">还没有互动记录。记下第一次见面、电话或消息，首页的“该联系了”会开始工作。</div>
                {/if}
            </section>

            <section class="rm-detail-section">
                <div class="rm-section-head">
                    <h3 style="margin:0">往来账单</h3>
                    <button class="rm-link" type="button" on:click={onAddLedger}>+ 记一笔往来</button>
                </div>
                {#if ledger.length}
                    <div class="rm-chips" style="margin-bottom:9px">
                        <span class="rm-chip">我欠对方 {formatAmount(ledgerSummary.iOwe)}</span>
                        <span class="rm-chip">对方欠我 {formatAmount(ledgerSummary.theyOwe)}</span>
                        {#if ledgerSummary.open}<span class="rm-chip primary">{ledgerSummary.open} 笔待结清</span>{/if}
                        {#if ledgerSummary.overdue}<span class="rm-chip danger">{ledgerSummary.overdue} 笔已逾期</span>{/if}
                    </div>
                    <div class="rm-list">
                        {#each ledger as entry (entry.id)}
                            <div class="rm-list-row" style="cursor:default;align-items:flex-start">
                                <div class="rm-list-main">
                                    <div class="rm-list-name">
                                        {entry.content || ledgerCategoryLabel(entry.category)}
                                        <span class="rm-chip {entry.direction === 'theyOwe' ? 'primary' : ''}">{ledgerDirectionLabel(entry.direction)}</span>
                                        <span class="rm-chip">{ledgerCategoryLabel(entry.category)}</span>
                                        {#if entry.settled}<span class="rm-chip">已结清</span>{/if}
                                        {#if !entry.settled && entry.dueAt && entry.dueAt < todayString()}<span class="rm-chip danger">已逾期</span>{/if}
                                    </div>
                                    <div class="rm-list-sub">
                                        {formatDateFullCN(entry.occurredAt)}{entry.dueAt ? ` · 到期 ${formatDateFullCN(entry.dueAt)}` : ""} · {formatAmount(entry.amount)}
                                    </div>
                                </div>
                                <div class="rm-row-actions" style="opacity:1">
                                    <button class="rm-btn rm-btn-sm" type="button" on:click={() => onToggleLedger(entry)}>{entry.settled ? "恢复" : "结清"}</button>
                                    <button class="rm-btn rm-btn-sm" type="button" on:click={() => onEditLedger(entry)}>编辑</button>
                                    <button class="rm-btn rm-btn-sm rm-btn-danger" type="button" on:click={() => onDeleteLedger(entry)}>删除</button>
                                </div>
                            </div>
                        {/each}
                    </div>
                {:else}
                    <div class="rm-empty" style="padding:24px">
                        <div class="rm-empty-mark">¥</div>
                        <strong>还没有往来账单</strong>
                        <p>记录金钱、物品或人情，区分我欠对方和对方欠我。</p>
                    </div>
                {/if}
            </section>

            {/if}
        </div>

        <footer class="rm-drawer-foot">
            <button class="rm-btn" type="button" on:click={() => onOpenDoc(contact)}>打开文档</button>
            <button class="rm-btn" type="button" on:click={() => onEdit(contact)}>编辑资料</button>
            <div style="flex:1"></div>
            <button class="rm-btn rm-btn-danger" type="button" on:click={() => onDelete(contact, deleteDocument)}>删除</button>
        </footer>
    </div>
</div>

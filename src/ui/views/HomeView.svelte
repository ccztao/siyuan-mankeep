<script lang="ts">
    import type { AnniversaryInfo, BirthdayInfo, Contact } from "../../types";
    import type { RecentContact, StaleContact as Stale } from "../../services/interactions";
    import { kindLabel } from "../../services/interactions";
    import Avatar from "../components/Avatar.svelte";
    import Select from "../components/Select.svelte";
    import { formatDateCN, relativeDays, todayString, weekdayCN } from "../../domain/format";

    export let contacts: Contact[] = [];
    export let birthdays: BirthdayInfo[] = [];
    export let anniversaries: AnniversaryInfo[] = [];
    export let stale: Stale[] = [];
    export let birthdayRange: "week" | "month" | "30d" = "30d";
    export let onBirthdayRangeChange: (value: "week" | "month" | "30d") => void = () => {};
    export let recentContactList: RecentContact[] = [];
    export let recentCount = 0;
    export let recentRange: "week" | "month" | "30d" = "30d";
    export let onRecentRangeChange: (value: "week" | "month" | "30d") => void = () => {};
    export let onOpen: (contact: Contact) => void = () => {};
    export let onNavigate: (view: "people") => void = () => {};

    $: today = todayString();
    $: todayLabel = `${today.slice(5, 7)} 月 ${today.slice(8, 10)} 日 · ${weekdayCN(today)}`;
    $: visibleBirthdays = birthdays.slice(0, 6);
    $: visibleAnniversaries = anniversaries.slice(0, 6);
    $: visibleRecent = recentContactList.slice(0, 6);
    $: neverCount = stale.filter((item) => item.never).length;
    $: recentEmptyText = `${recentRangeLabel(recentRange)}还没有联系记录`;
    const rangeChoices = [
        { value: "week", label: "本周" },
        { value: "month", label: "本月" },
        { value: "30d", label: "未来30天" },
    ];
    const recentRangeChoices = [
        { value: "week", label: "本周" },
        { value: "month", label: "本月" },
        { value: "30d", label: "过去30天" },
    ];

    function birthdayRangeLabel(range: "week" | "month" | "30d"): string {
        return range === "week" ? "本周" : range === "month" ? "本月" : "未来30天";
    }

    function recentRangeLabel(range: "week" | "month" | "30d"): string {
        return range === "week" ? "本周" : range === "month" ? "本月" : "过去30天";
    }
</script>

<div class="rm-page">
    <div class="rm-hero">
        <div>
            <p>{todayLabel} · 生日、纪念日、久未联系和最近互动都在这里</p>
        </div>
    </div>

    <div class="rm-stats">
        <div class="rm-stat">
            <div class="rm-stat-label">联系人</div>
            <div class="rm-stat-value">{contacts.length}</div>
            <div class="rm-stat-hint">一人一篇文档，数据库同步</div>
        </div>
        <div class="rm-stat">
            <div class="rm-stat-head">
                <div class="rm-stat-label">近期生日</div>
                <Select className="rm-custom-range" value={birthdayRange} options={rangeChoices} ariaLabel="近期生日范围" onchange={(next) => onBirthdayRangeChange(next as "week" | "month" | "30d")} />
            </div>
            <div class="rm-stat-value">{birthdays.length}</div>
            <div class="rm-stat-hint">{birthdayRangeLabel(birthdayRange)}内（含今天）</div>
        </div>
        <div class="rm-stat">
            <div class="rm-stat-label">待联系</div>
            <div class="rm-stat-value">{stale.length}</div>
            <div class="rm-stat-hint">{neverCount ? `${neverCount} 人从未记录互动` : "按联系节奏提醒"}</div>
        </div>
        <div class="rm-stat">
            <div class="rm-stat-head">
                <div class="rm-stat-label">近期联系</div>
                <Select className="rm-custom-range" value={recentRange} options={recentRangeChoices} ariaLabel="近期联系范围" onchange={(next) => onRecentRangeChange(next as "week" | "month" | "30d")} />
            </div>
            <div class="rm-stat-value">{recentCount}</div>
            <div class="rm-stat-hint">{recentRangeLabel(recentRange)}有互动记录的联系人</div>
        </div>
    </div>

    <div class="rm-home-pair">
    <section class="rm-section">
        <div class="rm-section-head">
            <h2>近期生日</h2>
            <button class="rm-link" type="button" on:click={() => onNavigate("people")}>查看全部 →</button>
        </div>
        {#if visibleBirthdays.length}
            <div class="rm-list">
                {#each visibleBirthdays as item (item.contact.itemId)}
                    <div class="rm-list-row" role="button" tabindex="0" on:click={() => onOpen(item.contact)} on:keydown={(event) => event.key === "Enter" && onOpen(item.contact)}>
                        <Avatar name={item.contact.name} group={item.contact.group} photo={item.contact.photo} />
                        <div class="rm-list-main">
                            <div class="rm-list-name">
                                {item.contact.name}
                                {#if item.age !== undefined && item.age > 0 && item.age < 130}
                                    <span class="rm-chip">{item.age} 岁</span>
                                {/if}
                                {#if item.contact.isLunar}
                                    <span class="rm-chip">农历</span>
                                {/if}
                            </div>
                            <div class="rm-list-sub">
                                {formatDateCN(item.nextDate)}
                                {#if item.lunarText} · {item.lunarText}{/if}
                            </div>
                        </div>
                        <div class="rm-list-meta">
                            <strong>{relativeDays(item.days)}</strong>
                        </div>
                    </div>
                {/each}
            </div>
        {:else}
            <div class="rm-empty">
                <div class="rm-empty-mark">🎂</div>
                <strong>近期没有生日</strong>
                <p>给联系人补上生日后，这里会按公历或农历提醒你。</p>
            </div>
        {/if}
    </section>

    <section class="rm-section">
        <div class="rm-section-head">
            <h2>近期纪念日</h2>
            <button class="rm-link" type="button" on:click={() => onNavigate("people")}>查看全部 →</button>
        </div>
        {#if visibleAnniversaries.length}
            <div class="rm-list">
                {#each visibleAnniversaries as item (item.anniversary.id)}
                    <div class="rm-list-row" role="button" tabindex="0" on:click={() => onOpen(item.contact)} on:keydown={(event) => event.key === "Enter" && onOpen(item.contact)}>
                        <Avatar name={item.contact.name} group={item.contact.group} photo={item.contact.photo} />
                        <div class="rm-list-main">
                            <div class="rm-list-name">
                                {item.contact.name}
                                <span class="rm-chip">{item.anniversary.title}</span>
                                {#if item.years > 0}<span class="rm-chip">{item.years} 周年</span>{/if}
                            </div>
                            <div class="rm-list-sub">
                                {formatDateCN(item.nextDate)}{item.anniversary.note ? ` · ${item.anniversary.note}` : ""}
                            </div>
                        </div>
                        <div class="rm-list-meta">
                            <strong>{relativeDays(item.days)}</strong>
                        </div>
                    </div>
                {/each}
            </div>
        {:else}
            <div class="rm-empty">
                <div class="rm-empty-mark">◌</div>
                <strong>近期没有纪念日</strong>
                <p>在人物详情里添加相识、结婚等纪念日，这里会提前提醒。</p>
            </div>
        {/if}
    </section>

    </div>

    <section class="rm-section">
        <div class="rm-section-head">
            <h2>近期联系了</h2>
            <button class="rm-link" type="button" on:click={() => onNavigate("people")}>查看全部 →</button>
        </div>
        {#if visibleRecent.length}
            <div class="rm-list">
                {#each visibleRecent as item (item.contact.docId)}
                    <div class="rm-list-row" role="button" tabindex="0" on:click={() => onOpen(item.contact)} on:keydown={(event) => event.key === "Enter" && onOpen(item.contact)}>
                        <Avatar name={item.contact.name} group={item.contact.group} photo={item.contact.photo} />
                        <div class="rm-list-main">
                            <div class="rm-list-name">
                                {item.contact.name}
                                <span class="rm-chip">{kindLabel(item.kind)}</span>
                            </div>
                            <div class="rm-list-sub">
                                {formatDateCN(item.date)}{item.note ? ` · ${item.note}` : ""}
                            </div>
                        </div>
                        <div class="rm-list-meta">
                            <strong>{item.days === 0 ? "今天" : `${item.days} 天前`}</strong>
                            <span>最近联系</span>
                        </div>
                    </div>
                {/each}
            </div>
        {:else}
            <div class="rm-empty">
                <div class="rm-empty-mark">💬</div>
                <strong>{recentEmptyText}</strong>
                <p>在联系人详情里记录一次见面、电话或消息，这里会显示最近联系过的人。</p>
            </div>
        {/if}
    </section>
</div>

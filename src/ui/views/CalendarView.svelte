<script lang="ts">
    import type { AnniversaryStore, Contact, InteractionStore } from "../../types";
    import { Cake, ChevronLeft, ChevronRight, MessageCircle, PartyPopper } from "@lucide/svelte";
    import { dateToString, parseDateString, todayString } from "../../domain/format";
    import { LUNAR_DAY_NAMES, LUNAR_MONTH_NAMES, solarToLunar } from "../../domain/lunar";

    export let contacts: Contact[] = [];
    export let anniversaries: AnniversaryStore = { version: 1, anniversaries: [] };
    export let interactions: InteractionStore = { version: 1, events: [] };
    export let onOpenContact: (contact: Contact) => void = () => {};
    export let onAddInteraction: (date: string) => void = () => {};
    export let onDeleteInteractions: (ids: string[]) => void = () => {};

    const WEEKDAYS = ["一", "二", "三", "四", "五", "六", "日"];
    const today = todayString();
    let cursor = new Date(new Date().getFullYear(), new Date().getMonth(), 1);

    $: year = cursor.getFullYear();
    $: month = cursor.getMonth();
    $: monthLabel = `${year} 年 ${month + 1} 月`;
    $: firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7;
    $: daysInMonth = new Date(year, month + 1, 0).getDate();
    $: cells = [
        ...Array.from({ length: firstWeekday }, () => null),
        ...Array.from({ length: daysInMonth }, (_, index) => index + 1),
    ];

    function lunarLabel(day: number): string {
        const lunar = solarToLunar(new Date(year, month, day));
        if (!lunar) return "";
        if (lunar.day === 1) return `${lunar.leap ? "闰" : ""}${LUNAR_MONTH_NAMES[lunar.month - 1]}月`;
        return LUNAR_DAY_NAMES[lunar.day - 1] ?? "";
    }

    function changeMonth(delta: number) {
        cursor = new Date(year, month + delta, 1);
    }

    function goToday() {
        const now = new Date();
        cursor = new Date(now.getFullYear(), now.getMonth(), 1);
    }

    function uniqueContacts(items: Contact[]): Contact[] {
        return [...new Map(items.map((contact) => [contact.docId, contact])).values()];
    }

    function birthdaysOn(day: number): Contact[] {
        const date = new Date(year, month, day);
        const lunar = solarToLunar(date);
        return uniqueContacts(contacts.filter((contact) => {
            if (!contact.birthday) return false;
            const parsed = parseDateString(contact.birthday);
            if (!parsed) return false;
            if (contact.isLunar) {
                return Boolean(lunar && lunar.month === parsed.getMonth() + 1 && lunar.day === parsed.getDate());
            }
            return parsed.getMonth() === month && parsed.getDate() === day;
        }));
    }

    function anniversariesOn(day: number): Array<{ contact: Contact; title: string }> {
        const result: Array<{ contact: Contact; title: string }> = [];
        for (const item of anniversaries.anniversaries) {
            const parsed = parseDateString(item.date);
            if (!parsed || parsed.getMonth() !== month || parsed.getDate() !== day) continue;
            const contact = contacts.find((person) => person.docId === item.personDocId);
            if (contact) result.push({ contact, title: item.title });
        }
        return result;
    }

    interface InteractionGroup {
        id: string;
        contacts: Contact[];
        eventIds: string[];
        note: string;
        location: string;
    }

    function buildInteractionMap(eventStore: InteractionStore, contactList: Contact[]): Map<string, InteractionGroup[]> {
        const byDate = new Map<string, InteractionGroup[]>();
        for (const event of eventStore.events) {
            const contact = contactList.find((item) => item.docId === event.docId);
            if (!contact) continue;
            const groups = byDate.get(event.date) ?? [];
            const key = event.groupId || event.id;
            let group = groups.find((item) => item.id === key);
            if (!group) {
                group = { id: key, contacts: [], eventIds: [], note: event.note, location: event.location ?? "" };
                groups.push(group);
                byDate.set(event.date, groups);
            }
            if (!group.contacts.some((item) => item.docId === contact.docId)) group.contacts.push(contact);
            if (!group.eventIds.includes(event.id)) group.eventIds.push(event.id);
            if (!group.location && event.location) group.location = event.location;
        }
        return byDate;
    }

    // 让日历直接依赖互动数据；保存后 prop 更新会立即重建日期索引。
    $: interactionsByDate = buildInteractionMap(interactions, contacts);

    function names(items: Contact[], max = 2): string {
        const visible = items.slice(0, max).map((contact) => contact.name).join("、");
        return items.length > max ? `${visible} +${items.length - max}` : visible;
    }
</script>

<div class="rm-page">
    <div class="rm-calendar-toolbar">
        <div class="rm-calendar-title">{monthLabel}</div>
        <div class="rm-calendar-actions">
            <button class="rm-icon-btn" type="button" aria-label="上个月" title="上个月" on:click={() => changeMonth(-1)}><ChevronLeft size={16} strokeWidth={1.8} /></button>
            <button class="rm-btn rm-btn-sm" type="button" on:click={goToday}>今天</button>
            <button class="rm-icon-btn" type="button" aria-label="下个月" title="下个月" on:click={() => changeMonth(1)}><ChevronRight size={16} strokeWidth={1.8} /></button>
        </div>
    </div>

    <div class="rm-calendar-legend">
        <span><Cake size={13} strokeWidth={1.8} />生日</span>
        <span><PartyPopper size={13} strokeWidth={1.8} />纪念日</span>
        <span><MessageCircle size={13} strokeWidth={1.8} />近期联系</span>
    </div>

    <div class="rm-calendar-weekdays">
        {#each WEEKDAYS as weekday}
            <div>{weekday}</div>
        {/each}
    </div>

    <div class="rm-calendar-grid">
        {#each cells as day}
            {#if day === null}
                <div class="rm-calendar-day empty"></div>
            {:else}
                {@const birthdays = birthdaysOn(day)}
                {@const anniversariesToday = anniversariesOn(day)}
                {@const iso = dateToString(new Date(year, month, day))}
                {@const recentGroups = interactionsByDate.get(iso) ?? []}
                <div class="rm-calendar-day {iso === today ? 'today' : ''}" role="button" tabindex="0" title="点击记录互动" on:click={() => onAddInteraction(iso)} on:keydown={(event) => { if (event.target === event.currentTarget && event.key === "Enter") onAddInteraction(iso); }}>
                    <div class="rm-calendar-day-head">
                        <span class="rm-calendar-day-number">{day}</span>
                        {#if lunarLabel(day)}<span class="rm-calendar-lunar">{lunarLabel(day)}</span>{/if}
                    </div>
                    <div class="rm-calendar-events">
                        {#if birthdays.length}
                            <button class="rm-calendar-event birthday" type="button" title={`生日：${birthdays.map((contact) => contact.name).join("、")}`} on:click|stopPropagation={() => onOpenContact(birthdays[0])}>
                                <Cake size={11} strokeWidth={1.8} />
                                <span>{names(birthdays)}</span>
                            </button>
                        {/if}
                        {#if anniversariesToday.length}
                            <button class="rm-calendar-event anniversary" type="button" title={anniversariesToday.map((item) => `${item.contact.name} · ${item.title}`).join("、")} on:click|stopPropagation={() => onOpenContact(anniversariesToday[0].contact)}>
                                <PartyPopper size={11} strokeWidth={1.8} />
                                <span>{anniversariesToday.slice(0, 2).map((item) => item.contact.name).join("、")}{anniversariesToday.length > 2 ? ` +${anniversariesToday.length - 2}` : ""}</span>
                            </button>
                        {/if}
                        {#each recentGroups as group (group.id)}
                            <div class="rm-calendar-event recent rm-calendar-event-group" role="group" title={`${group.note || "互动记录"}${group.location ? ` · ${group.location}` : ""}：${group.contacts.map((contact) => contact.name).join("、")}`} on:click|stopPropagation on:keydown|stopPropagation>
                                <MessageCircle size={11} strokeWidth={1.8} />
                                <span class="rm-calendar-event-names">
                                    {#each group.contacts as contact (contact.docId)}
                                        <button class="rm-calendar-person" type="button" on:click|stopPropagation={() => onOpenContact(contact)}>{contact.name}</button>
                                    {/each}
                                </span>
                                <button class="rm-calendar-event-remove" type="button" aria-label="删除互动记录" title="删除互动记录" on:click|stopPropagation={() => onDeleteInteractions(group.eventIds)}>
                                    <svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>
                                </button>
                            </div>
                        {/each}
                    </div>
                </div>
            {/if}
        {/each}
    </div>
</div>

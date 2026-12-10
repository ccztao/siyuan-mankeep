<script lang="ts">
    import type { Contact, InteractionKind } from "../../types";
    import Select from "./Select.svelte";

    export let contacts: Contact[] = [];
    export let date = "";
    export let preselectedDocIds: string[] = [];
    export let initialNote = "";
    export let initialKind: InteractionKind = "meeting";
    export let busy = false;
    export let error = "";
    export let onSave: (payload: { date: string; kind: InteractionKind; note: string; location: string; docIds: string[] }) => void = () => {};
    export let onDirtyChange: (dirty: boolean) => void = () => {};

    let dateValue = date;
    let kind: InteractionKind = initialKind;
    let note = initialNote;
    let location = "";
    let query = "";
    let selected = new Set<string>(preselectedDocIds);
    let localError = "";
    let lastDirty = false;
    const kindChoices = [
        { value: "meeting", label: "见面" }, { value: "call", label: "电话" }, { value: "voice", label: "语音" },
        { value: "video", label: "视频" }, { value: "message", label: "消息" }, { value: "gift", label: "礼物" }, { value: "other", label: "其他" },
    ];

    function snapshot(currentDate: string, currentKind: InteractionKind, currentNote: string, currentLocation: string, currentSelected: Set<string>): string {
        return JSON.stringify({
            date: currentDate,
            kind: currentKind,
            note: currentNote,
            location: currentLocation,
            selected: [...currentSelected].sort(),
        });
    }

    const initialSnapshot = snapshot(dateValue, kind, note, location, selected);

    $: {
        // 显式传入字段，Svelte 才能追踪日历互动表单的未保存状态。
        const dirty = snapshot(dateValue, kind, note, location, selected) !== initialSnapshot;
        if (dirty !== lastDirty) {
            lastDirty = dirty;
            onDirtyChange(dirty);
        }
    }

    $: selectedCount = selected.size;
    $: selectedContacts = [...selected]
        .map((docId) => contacts.find((contact) => contact.docId === docId))
        .filter((contact): contact is Contact => Boolean(contact));
    $: normalizedQuery = query.trim().toLowerCase();
    $: filtered = contacts
        .filter((contact) => {
            if (!normalizedQuery) return true;
            // 联系人选择器按姓名过滤；若把城市、地址、备注也纳入，
            // 搜“江”会匹配到大量“浙江”等无关联系人。
            return [contact.name, contact.englishName]
                .some((field) => typeof field === "string" && field.toLowerCase().includes(normalizedQuery));
        })
        .sort((a, b) => a.name.localeCompare(b.name, "zh-Hans-CN"));

    function toggleContact(docId: string, checked: boolean) {
        const next = new Set(selected);
        if (checked) next.add(docId);
        else next.delete(docId);
        selected = next;
        localError = "";
    }

    function submit() {
        localError = "";
        if (!dateValue) {
            localError = "请选择日期";
            return;
        }
        if (!selected.size) {
            localError = "至少选择一位联系人";
            return;
        }
        onSave({ date: dateValue, kind, note: note.trim(), location: kind === "meeting" ? location.trim() : "", docIds: [...selected] });
    }
</script>

<form id="rm-calendar-interaction-form" on:submit|preventDefault={submit}>
    {#if localError}<div class="rm-error">{localError}</div>{/if}
    {#if error}<div class="rm-error">{error}</div>{/if}

    <div class="rm-form-grid">
        <div class="rm-field">
            <label class="rm-label" for="rm-calendar-date">日期</label>
            <input id="rm-calendar-date" class="rm-input" type="date" bind:value={dateValue} disabled={busy} />
        </div>
        <div class="rm-field">
            <label class="rm-label" for="rm-calendar-kind">类型</label>
            <Select id="rm-calendar-kind" value={kind} options={kindChoices} disabled={busy} ariaLabel="类型" onchange={(next) => (kind = next as InteractionKind)} />
        </div>
        {#if kind === "meeting"}
            <div class="rm-field full">
                <label class="rm-label" for="rm-calendar-location">见面地点</label>
                <input id="rm-calendar-location" class="rm-input" bind:value={location} placeholder="例如：某某餐厅 / 咖啡店 / 公司会议室" disabled={busy} />
            </div>
        {/if}
        <div class="rm-field full">
            <label class="rm-label" for="rm-calendar-contact-search">联系人<span class="req">*</span></label>
            <div class="rm-contact-picker">
                {#each selectedContacts as contact (contact.docId)}
                    <span class="rm-contact-chip">
                        {contact.name}
                        <button type="button" aria-label={`移除 ${contact.name}`} title={`移除 ${contact.name}`} on:click={() => toggleContact(contact.docId, false)} disabled={busy}>
                            <svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>
                        </button>
                    </span>
                {/each}
                <input
                    id="rm-calendar-contact-search"
                    class="rm-contact-search"
                    placeholder={selectedCount ? "继续搜索姓名…" : "搜索姓名…"}
                    disabled={busy}
                    on:input={(event) => (query = event.currentTarget.value)}
                    on:keyup={(event) => (query = event.currentTarget.value)}
                    on:compositionend={(event) => (query = event.currentTarget.value)}
                />
            </div>
            <span class="rm-hint">可多选。多人聚餐、聚会等同一件事，会分别写入每个人的互动记录。</span>
        </div>
        <div class="rm-field full">
            <div class="rm-calendar-contact-list">
                {#each filtered as contact (contact.docId)}
                    <label class="rm-calendar-contact">
                        <input type="checkbox" checked={selected.has(contact.docId)} on:change={(event) => toggleContact(contact.docId, event.currentTarget.checked)} disabled={busy} />
                        <span class="rm-calendar-contact-main">
                            <strong>{contact.name}</strong>
                            <span>{[contact.org, contact.phone].filter(Boolean).join(" · ") || "未填写单位和电话"}</span>
                        </span>
                    </label>
                {:else}
                    <span class="rm-hint">没有匹配的联系人</span>
                {/each}
            </div>
            <span class="rm-hint">已选择 {selectedCount} 人 · 当前显示 {filtered.length} 人</span>
        </div>
        <div class="rm-field full">
            <label class="rm-label" for="rm-calendar-note">内容</label>
            <textarea id="rm-calendar-note" class="rm-textarea" bind:value={note} placeholder="例如：一起吃饭，聊了工作和近况…" disabled={busy}></textarea>
        </div>
    </div>
</form>

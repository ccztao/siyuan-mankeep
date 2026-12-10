<script lang="ts">
    import type { Contact, Organization } from "../../types";

    export let organization: Organization;
    export let candidates: Contact[] = [];
    export let busy = false;
    export let onAdd: (docIds: string[]) => void = () => {};
    export let onClose: () => void = () => {};

    let query = "";
    let selected: Set<string> = new Set();

    $: filtered = candidates.filter((contact) => {
        const value = query.trim().toLowerCase();
        if (!value) return true;
        return [contact.name, contact.phone, contact.email, contact.org].some((field) => field.toLowerCase().includes(value));
    });
    $: allSelected = filtered.length > 0 && filtered.every((contact) => selected.has(contact.docId));

    function toggle(docId: string) {
        const next = new Set(selected);
        if (next.has(docId)) next.delete(docId);
        else next.add(docId);
        selected = next;
    }

    function toggleAll() {
        const next = new Set(selected);
        if (allSelected) filtered.forEach((contact) => next.delete(contact.docId));
        else filtered.forEach((contact) => next.add(contact.docId));
        selected = next;
    }

    function submit() {
        if (!selected.size) return;
        onAdd([...selected]);
    }
</script>

<div class="rm-modal-backdrop" role="presentation" on:click|self={onClose}>
    <div class="rm-modal" role="dialog" aria-modal="true" aria-label={`添加成员到 ${organization.name}`}>
        <header class="rm-modal-head">
            <h2>添加成员到「{organization.name}」</h2>
            <button class="rm-icon-btn" type="button" aria-label="关闭" on:click={onClose}>
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>
            </button>
        </header>
        <div class="rm-modal-body">
            <div class="rm-hint" style="margin-bottom:10px">加入后默认按“在读 / 在职”建立经历，可在成员列表里补日期、角色和毕业 / 离职状态。</div>
            <div class="rm-toolbar" style="margin-bottom:10px">
                <div class="rm-search" style="max-width:none">
                    <span class="rm-search-icon">
                        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.2-3.2"/></svg>
                    </span>
                    <input class="rm-input" placeholder="搜索姓名、电话、当前组织…" bind:value={query} />
                </div>
                <button class="rm-btn rm-btn-sm" type="button" on:click={toggleAll}>{allSelected ? "取消全选" : "全选结果"}</button>
            </div>

            {#if filtered.length}
                <div class="rm-picker" style="max-height:360px;flex-direction:column;align-items:stretch">
                    {#each filtered as contact (contact.docId)}
                        <label class="rm-list-row" style="cursor:pointer;border-bottom:1px solid var(--rm-border)">
                            <input type="checkbox" checked={selected.has(contact.docId)} on:change={() => toggle(contact.docId)} />
                            <div class="rm-list-main">
                                <div class="rm-list-name">{contact.name}</div>
                                <div class="rm-list-sub">{[contact.org, contact.phone, contact.email].filter(Boolean).join(" · ") || "未填写联系方式"}</div>
                            </div>
                        </label>
                    {/each}
                </div>
            {:else}
                <div class="rm-empty" style="padding:30px">
                    <div class="rm-empty-mark">＋</div>
                    <strong>没有可添加的联系人</strong>
                    <p>所有联系人都已在这个组织里，或者还没有联系人。</p>
                </div>
            {/if}

            <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:16px">
                <button class="rm-btn" type="button" on:click={onClose} disabled={busy}>取消</button>
                <button class="rm-btn rm-btn-primary" type="button" on:click={submit} disabled={busy || selected.size === 0}>{busy ? "添加中…" : `加入组织（${selected.size}）`}</button>
            </div>
        </div>
    </div>
</div>

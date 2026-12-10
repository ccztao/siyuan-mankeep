<script lang="ts">
    import type { Contact, LedgerCategory, LedgerDirection, LedgerEntry } from "../../types";
    import { LEDGER_CATEGORIES, LEDGER_DIRECTIONS } from "../../services/ledger";
    import { todayString } from "../../domain/format";
    import Select from "./Select.svelte";

    export let contact: Contact;
    export let entry: LedgerEntry | null = null;
    export let busy = false;
    export let error = "";
    export let onSave: (patch: {
        category: LedgerCategory;
        direction: LedgerDirection;
        content: string;
        amount: number;
        occurredAt: string;
        dueAt: string;
        settled: boolean;
    }) => void = () => {};
    export let onCancel: () => void = () => {};

    let category: LedgerCategory = entry?.category ?? "money";
    let direction: LedgerDirection = entry?.direction ?? "iOwe";
    let content = entry?.content ?? "";
    let amountText = entry && entry.amount ? String(entry.amount) : "";
    let occurredAt = entry?.occurredAt ?? todayString();
    let dueAt = entry?.dueAt ?? "";
    let settled = entry?.settled ?? false;
    let localError = "";
    const categoryChoices = LEDGER_CATEGORIES.map((option) => ({ value: option.value, label: option.label }));
    const directionChoices = LEDGER_DIRECTIONS.map((option) => ({ value: option.value, label: option.label }));

    function submit() {
        localError = "";
        if (!content.trim()) {
            localError = "请填写具体内容";
            return;
        }
        if (dueAt && occurredAt && dueAt < occurredAt) {
            localError = "到期时间不能早于发生时间";
            return;
        }
        const amount = amountText.trim() ? Number(amountText) : 0;
        if (!Number.isFinite(amount) || amount < 0) {
            localError = "金额 / 估值必须是不小于 0 的数字";
            return;
        }
        onSave({ category, direction, content: content.trim(), amount, occurredAt, dueAt, settled });
    }
</script>

<form id="rm-ledger-form" on:submit|preventDefault={submit}>
    {#if localError}<div class="rm-error">{localError}</div>{/if}
    {#if error}<div class="rm-error">{error}</div>{/if}
    <div class="rm-hint" style="margin-bottom:12px">{contact.name} · 往来账单</div>
    <div class="rm-form-grid">
        <div class="rm-field">
            <label class="rm-label" for="rm-ledger-category">类别</label>
            <Select id="rm-ledger-category" value={category} options={categoryChoices} ariaLabel="类别" onchange={(next) => (category = next as LedgerCategory)} />
        </div>
        <div class="rm-field">
            <label class="rm-label" for="rm-ledger-direction">方向</label>
            <Select id="rm-ledger-direction" value={direction} options={directionChoices} ariaLabel="方向" onchange={(next) => (direction = next as LedgerDirection)} />
        </div>
        <div class="rm-field full">
            <label class="rm-label" for="rm-ledger-content">具体内容</label>
            <input id="rm-ledger-content" class="rm-input" bind:value={content} placeholder="例如：借出旅行费用 / 送茶叶 / 帮忙搬家" />
        </div>
        <div class="rm-field">
            <label class="rm-label" for="rm-ledger-amount">金额 / 估值</label>
            <input id="rm-ledger-amount" class="rm-input" type="text" inputmode="decimal" bind:value={amountText} placeholder="0.00" />
            <span class="rm-hint">物品、人情可填估值；留空按 0 计</span>
        </div>
        <div class="rm-field">
            <label class="rm-label" for="rm-ledger-occurred">发生时间</label>
            <input id="rm-ledger-occurred" class="rm-input" type="date" bind:value={occurredAt} />
        </div>
        <div class="rm-field">
            <label class="rm-label" for="rm-ledger-due">到期时间</label>
            <input id="rm-ledger-due" class="rm-input" type="date" bind:value={dueAt} />
            <span class="rm-hint">可选</span>
        </div>
        <div class="rm-field" style="justify-content:flex-end">
            <label class="rm-check">
                <input type="checkbox" bind:checked={settled} />
                已结清
            </label>
        </div>
    </div>
</form>

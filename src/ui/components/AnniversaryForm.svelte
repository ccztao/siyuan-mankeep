<script lang="ts">
    import type { Anniversary, Contact } from "../../types";
    import Select from "./Select.svelte";

    export let contact: Contact;
    export let anniversary: Anniversary | null = null;
    export let busy = false;
    export let error = "";
    export let onSave: (patch: { title: string; date: string; note: string }) => void = () => {};
    export let onCancel: () => void = () => {};

    const PRESETS = ["相识", "提亲", "领证", "结婚", "恋爱", "毕业", "入职", "生日", "其他"];
    const presetChoices = PRESETS.map((option) => ({ value: option, label: option }));
    let preset = anniversary && !PRESETS.includes(anniversary.title) ? "其他" : anniversary?.title ?? "相识";
    let customTitle = preset === "其他" ? anniversary?.title ?? "" : "";
    let date = anniversary?.date ?? "";
    let note = anniversary?.note ?? "";
    let localError = "";

    function submit() {
        localError = "";
        const title = preset === "其他" ? customTitle.trim() : preset;
        if (!title) {
            localError = "请填写纪念日名称";
            return;
        }
        if (!date) {
            localError = "请选择纪念日日期";
            return;
        }
        onSave({ title, date, note: note.trim() });
    }
</script>

<form id="rm-anniversary-form" on:submit|preventDefault={submit}>
    {#if localError}<div class="rm-error">{localError}</div>{/if}
    {#if error}<div class="rm-error">{error}</div>{/if}
    <div class="rm-hint" style="margin-bottom:12px">{contact.name} · 每年同月同日提醒</div>
    <div class="rm-form-grid">
        <div class="rm-field">
            <label class="rm-label" for="rm-anniversary-title">纪念日</label>
            <Select id="rm-anniversary-title" value={preset} options={presetChoices} ariaLabel="纪念日" onchange={(next) => (preset = next)} />
            {#if preset === "其他"}
                <input class="rm-input" bind:value={customTitle} placeholder="填写自定义纪念日名称" />
            {/if}
        </div>
        <div class="rm-field">
            <label class="rm-label" for="rm-anniversary-date">日期</label>
            <input id="rm-anniversary-date" class="rm-input" type="date" bind:value={date} />
            <span class="rm-hint">填首次发生的日期，之后每年提醒</span>
        </div>
        <div class="rm-field full">
            <label class="rm-label" for="rm-anniversary-note">备注</label>
            <textarea id="rm-anniversary-note" class="rm-textarea" bind:value={note} placeholder="例如：第一次一起吃饭；准备礼物…"></textarea>
        </div>
    </div>
</form>

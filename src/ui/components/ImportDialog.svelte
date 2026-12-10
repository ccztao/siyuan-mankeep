<script lang="ts">
    import type { Plugin } from "siyuan";
    import type { Contact, ContactsSettings } from "../../types";
    import { decodeVcfBuffer } from "../../domain/vcard";
    import { importVCard, previewVCard, type ImportResult, type VCardPreview } from "../../services/vcard";
    import Modal from "./Modal.svelte";

    export let plugin: Plugin;
    export let settings: ContactsSettings;
    export let contacts: Contact[] = [];
    export let onClose: () => void = () => {};
    export let onDone: () => void = () => {};

    let text = "";
    let preview: VCardPreview | null = null;
    let skipDuplicates = true;
    let busy = false;
    let progress = { done: 0, total: 0, name: "" };
    let result: ImportResult | null = null;
    let error = "";
    let fileName = "";

    async function readFile(event: Event) {
        const input = event.currentTarget as HTMLInputElement;
        const file = input.files?.[0];
        if (!file) return;
        fileName = file.name;
        error = "";
        try {
            const buffer = await file.arrayBuffer();
            text = decodeVcfBuffer(buffer);
            preview = previewVCard(text, contacts);
        } catch (e) {
            error = e instanceof Error ? e.message : String(e);
        }
    }

    function parseText() {
        error = "";
        result = null;
        if (!text.trim()) {
            error = "请先选择 .vcf 文件，或粘贴 vCard 文本。";
            return;
        }
        try {
            preview = previewVCard(text, contacts);
        } catch (e) {
            error = e instanceof Error ? e.message : String(e);
        }
    }

    async function runImport() {
        if (!preview || busy) return;
        busy = true;
        error = "";
        result = null;
        progress = { done: 0, total: preview.items.length, name: "" };
        try {
            result = await importVCard(plugin, settings, preview.items, {
                skipDuplicates,
                onProgress: (done, total, name) => { progress = { done, total, name }; },
            });
            onDone();
        } catch (e) {
            error = e instanceof Error ? e.message : String(e);
        } finally {
            busy = false;
        }
    }
</script>

<Modal title="导入 vCard" wide showFooter={false} onClose={busy ? () => {} : onClose}>
    <div class="rm-field">
        <label class="rm-label" for="rm-vcf">选择 .vcf 文件</label>
        <input id="rm-vcf" class="rm-input" type="file" accept=".vcf,text/vcard,text/x-vcard" on:change={readFile} disabled={busy} />
        {#if fileName}<span class="rm-hint">已读取：{fileName}</span>{/if}
    </div>

    <div class="rm-field" style="margin-top:12px">
        <label class="rm-label" for="rm-vcf-text">或粘贴 vCard 文本</label>
        <textarea id="rm-vcf-text" class="rm-textarea" bind:value={text} placeholder="BEGIN:VCARD&#10;VERSION:3.0&#10;FN:张三&#10;TEL:13800000000&#10;END:VCARD" style="min-height:110px"></textarea>
    </div>

    <div style="display:flex;align-items:center;gap:10px;margin-top:10px">
        <button class="rm-btn" type="button" on:click={parseText} disabled={busy}>解析预览</button>
        {#if preview}
            <span class="rm-hint">共 {preview.total} 张卡片，{preview.duplicates} 个同名</span>
        {/if}
    </div>

    {#if error}<div class="rm-error" style="margin-top:12px">{error}</div>{/if}

    {#if preview}
        <label class="rm-check" style="margin-top:10px">
            <input type="checkbox" bind:checked={skipDuplicates} />
            跳过与现有联系人同名的卡片
        </label>

        <div class="rm-import-list">
            {#each preview.items as item, index (index)}
                <div class="rm-import-row">
                    <div class="grow">
                        <div>{item.entry.name || "(无姓名)"}</div>
                        <div class="sub">{[item.entry.phone, item.entry.email, item.entry.org].filter(Boolean).join(" · ") || "无联系方式"}</div>
                    </div>
                    {#if item.duplicate}<span class="rm-chip danger">同名</span>{/if}
                </div>
            {/each}
        </div>

        {#if busy}
            <div class="rm-progress"><div style="width:{(progress.done / Math.max(1, progress.total)) * 100}%"></div></div>
            <div class="rm-hint">正在导入 {progress.done}/{progress.total}：{progress.name}</div>
        {/if}

        {#if result}
            <div class="rm-health ok" style="margin-top:12px">
                已创建 {result.created} 人，跳过 {result.skipped} 人{#if result.failed.length}，失败 {result.failed.length} 人{/if}。
            </div>
            {#if result.failed.length}
                <div class="rm-error">
                    {#each result.failed as failure}
                        {failure.name}：{failure.message}{"\n"}
                    {/each}
                </div>
            {/if}
        {/if}
    {:else}
        <div class="rm-empty" style="margin-top:14px;padding:28px">
            <div class="rm-empty-mark">.vcf</div>
            <strong>还没有可预览的卡片</strong>
            <p>支持 iOS、Google 通讯录等导出的 vCard 3.0/4.0，也会尽量兼容 2.1 的折行和编码。</p>
        </div>
    {/if}

    <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:18px">
        <button class="rm-btn" type="button" on:click={onClose} disabled={busy}>关闭</button>
        <button class="rm-btn rm-btn-primary" type="button" on:click={runImport} disabled={busy || !preview || preview.items.length === 0}>
            {busy ? "导入中…" : "开始导入"}
        </button>
    </div>
</Modal>

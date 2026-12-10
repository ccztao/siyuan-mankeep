<script lang="ts">
    import type { Plugin } from "siyuan";
    import type { ContactsSettings } from "../types";
    import { initializeWorkspace } from "../services/workspace";

    export let plugin: Plugin;
    export let onDone: (settings: ContactsSettings) => void = () => {};

    let notebookName = "Mankeep";
    let busy = false;
    let progress = "";
    let error = "";

    async function start() {
        if (busy) return;
        busy = true;
        error = "";
        progress = "准备中…";
        try {
            const settings = await initializeWorkspace(plugin, notebookName, (message) => { progress = message; });
            onDone(settings);
        } catch (e) {
            error = e instanceof Error ? e.message : String(e);
            progress = "";
        } finally {
            busy = false;
        }
    }
</script>

<div class="rm-wizard">
    <div class="rm-wizard-card">
        <div class="rm-wizard-mark"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg></div>
        <h1>把 Mankeep 放进思源</h1>
        <p>一个人一篇文档，结构化资料放在思源原生数据库里。你仍然可以用搜索、双链和同步。</p>

        <div class="rm-wizard-steps">
            <div class="rm-wizard-step">
                <span class="rm-wizard-step-num">1</span>
                <div><strong>建一个「Mankeep」笔记本</strong><br /><span class="rm-hint">已有同名笔记本会直接复用，不会覆盖里面的内容。</span></div>
            </div>
            <div class="rm-wizard-step">
                <span class="rm-wizard-step-num">2</span>
                <div><strong>「联系人总表」+ 原生数据库</strong><br /><span class="rm-hint">姓名、电话、生日、分组、标签、关系等字段会自动建好。</span></div>
            </div>
            <div class="rm-wizard-step">
                <span class="rm-wizard-step-num">3</span>
                <div><strong>开始录入第一个人</strong><br /><span class="rm-hint">之后可从 vCard 导入，也可以从已有笔记收编（后续版本）。</span></div>
            </div>
        </div>

        <div class="rm-field">
            <label class="rm-label" for="rm-notebook">笔记本名称</label>
            <input id="rm-notebook" class="rm-input" bind:value={notebookName} disabled={busy} placeholder="Mankeep" />
        </div>

        {#if error}
            <div class="rm-error" style="margin-top:12px">{error}</div>
        {/if}
        {#if progress}
            <div class="rm-wizard-progress">{progress}</div>
        {/if}

        <div style="display:flex;justify-content:flex-end;gap:8px;margin-top:20px">
            <button class="rm-btn rm-btn-primary" type="button" on:click={start} disabled={busy}>
                {busy ? "正在初始化…" : "初始化 Mankeep 工作区"}
            </button>
        </div>
    </div>
</div>

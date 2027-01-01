<script lang="ts">
    import { onDestroy } from "svelte";
    import type { Contact, ContactsSettings } from "../../types";
    import type { WorkspaceHealth } from "../../services/workspace";
    import type { ContactCardFields, MapProvider, ThemeColor, UiLanguage } from "../../services/data";
    import Select from "../components/Select.svelte";
    import RegionPicker from "../components/RegionPicker.svelte";
    import { getDiagnosticReport } from "../../services/diagnostics";
    import { previewJsonExport, type JsonImportPreview } from "../../services/jsonImport";

    export let settings: ContactsSettings;
    export let contacts: Contact[] = [];
    export let selfDocId = "";
    export let onSelfChange: (contact: Contact | null) => void = () => {};
    export let health: WorkspaceHealth | null = null;
    export let busy = false;
    export let onSave: (patch: { staleDays: number; birthdayWindowDays: number }) => void = () => {};
    export let onRepair: () => void = () => {};
    export let onReinitialize: () => void = () => {};
    export let onBackup: () => void = () => {};
    export let onRestore: () => void = () => {};
    export let backupBusy = false;
    export let syncingInteractionDocs = false;
    export let onSyncInteractionDocs: () => void = () => {};
    export let onExportVCard: () => void = () => {};
    export let onExportJson: () => void = () => {};
    export let onImport: () => void = () => {};
    export let onOpenHost: () => void = () => {};
    export let onRenameNotebook: (name: string) => Promise<boolean> = async () => false;
    export let themeColor: ThemeColor = "blue";
    export let onThemeChange: (theme: ThemeColor) => void = () => {};
    export let mapProvider: MapProvider = "amap";
    export let onMapProviderChange: (provider: MapProvider) => void = () => {};
    export let language: UiLanguage = "zh";
    export let onLanguageChange: (language: UiLanguage) => void = () => {};
    export let cardFields: ContactCardFields = { org: true, phone: true, wechat: true, email: true, birthday: true, tags: true, group: true };
    export let onCardFieldsChange: (fields: ContactCardFields) => void = () => {};
    export let amapKey = "";
    export let onAmapKeyChange: (key: string) => void = () => {};
    export let mapDefaultRegion = "";
    export let onMapDefaultRegionChange: (region: string) => void = () => {};

    const THEME_OPTIONS: Array<{ value: ThemeColor; label: string; desc: string }> = [
        { value: "blue", label: "领英蓝", desc: "默认，冷静专业" },
        { value: "orange", label: "暖橘", desc: "温暖有质感" },
        { value: "green", label: "松绿", desc: "沉静自然" },
        { value: "purple", label: "暮紫", desc: "柔和有层次" },
    ];

    let staleDays = settings.staleDays;
    let birthdayWindowDays = settings.birthdayWindowDays;
    let notebookDraft = settings.notebookName;
    let amapKeyDraft = amapKey;
    let renamingNotebook = false;

    $: dirty = staleDays !== settings.staleDays || birthdayWindowDays !== settings.birthdayWindowDays;
    $: selfChoices = [{ value: "", label: "未设置本人" }, ...contacts.map((contact) => ({ value: contact.docId, label: contact.name }))];
    const languageChoices = [{ value: "zh", label: "中文" }, { value: "en", label: "English" }];
    const mapChoices = [
        { value: "amap", label: "高德地图（默认）" },
        { value: "baidu", label: "百度地图" },
        { value: "google", label: "Google 地图" },
    ];
    $: notebookDirty = notebookDraft.trim() !== settings.notebookName;

    function save() {
        onSave({
            staleDays: Math.max(1, Math.floor(staleDays || 60)),
            birthdayWindowDays: Math.max(1, Math.floor(birthdayWindowDays || 30)),
        });
    }

    let jsonInput: HTMLInputElement | null = null;
    let jsonPreview: JsonImportPreview | null = null;
    let jsonFileName = "";
    async function readJsonPreview(event: Event) {
        const input = event.currentTarget as HTMLInputElement;
        const file = input.files?.[0];
        if (!file) return;
        jsonFileName = file.name;
        try {
            jsonPreview = previewJsonExport(await file.text());
        } catch (error) {
            jsonPreview = { valid: false, errors: [error instanceof Error ? error.message : String(error)], version: null, exportedAt: "", counts: { contacts: 0, organizations: 0, memberships: 0, interactions: 0, anniversaries: 0, ledger: 0 }, warnings: [] };
        }
        input.value = "";
    }
    let diagnosticCopied = false;
    let diagnosticTimer = 0;
    onDestroy(() => window.clearTimeout(diagnosticTimer));
    let diagnosticCopyError = false;
    function legacyCopy(text: string): boolean {
        const area = document.createElement("textarea");
        area.value = text;
        area.style.position = "fixed";
        area.style.opacity = "0";
        document.body.appendChild(area);
        area.select();
        let ok = false;
        try { ok = document.execCommand("copy"); } catch { ok = false; }
        area.remove();
        return ok;
    }
    async function copyDiagnostics() {
        const text = getDiagnosticReport();
        let ok = false;
        if (navigator.clipboard?.writeText) {
            try { await navigator.clipboard.writeText(text); ok = true; } catch { ok = false; }
        }
        // 局域网 HTTP 页面通常没有 navigator.clipboard，退回 execCommand。
        if (!ok) ok = legacyCopy(text);
        diagnosticCopyError = !ok;
        diagnosticCopied = ok;
        window.clearTimeout(diagnosticTimer);
        diagnosticTimer = window.setTimeout(() => { diagnosticCopied = false; diagnosticCopyError = false; }, 2500);
    }

    async function renameNotebook() {
        if (!notebookDirty || renamingNotebook) return;
        renamingNotebook = true;
        const ok = await onRenameNotebook(notebookDraft.trim());
        if (!ok) notebookDraft = settings.notebookName;
        renamingNotebook = false;
    }
</script>

<div class="rm-page">
    <div class="rm-hero">
        <div>
            <p>工作区锚点、提醒节奏和数据出口。结构化资料始终在思源原生数据库里。</p>
        </div>
    </div>

    <div class="rm-settings-grid">
        <section class="rm-panel">
            <h2>工作区</h2>
            <p class="rm-desc">插件通过下面四个锚点找到「联系人总表」和数据库。不要手动删除它们。</p>

            {#if health}
                <div class="rm-health {health.ok ? 'ok' : 'bad'}">
                    <span>{health.ok ? "●" : "▲"}</span>
                    <span>{health.message}</span>
                </div>
            {/if}

            <dl class="rm-kv">
                <dt>笔记本</dt>
                <dd>
                    <div class="rm-notebook-edit">
                        <input
                            class="rm-input rm-notebook-input"
                            aria-label="笔记本名称"
                            bind:value={notebookDraft}
                            disabled={renamingNotebook || busy}
                            on:keydown={(event) => {
                                if (event.key === "Enter") void renameNotebook();
                                if (event.key === "Escape") notebookDraft = settings.notebookName;
                            }}
                        />
                        <button class="rm-btn rm-btn-primary rm-notebook-save" type="button" on:click={renameNotebook} disabled={!notebookDirty || renamingNotebook || busy}>
                            {renamingNotebook ? "保存中…" : "重命名"}
                        </button>
                    </div>
                    <span class="rm-notebook-id">{settings.notebookId}</span>
                </dd>
                <dt>宿主文档</dt><dd>{settings.hostDocId}</dd>
                <dt>数据库</dt><dd>{settings.avId}</dd>
                <dt>数据库块</dt><dd>{settings.dbBlockId}</dd>
            </dl>

            <div class="rm-settings-actions">
                <button class="rm-btn" type="button" on:click={onOpenHost}>打开联系人总表</button>
                <button class="rm-btn" type="button" on:click={onRepair} disabled={busy}>{busy ? "处理中…" : "体检并补建字段"}</button>
                <button class="rm-btn" type="button" on:click={onReinitialize} disabled={busy}>重新扫描工作区</button>
            </div>
        </section>


        <section class="rm-panel">
            <h2>数据出口</h2>
            <p class="rm-desc">vCard 只含联系人资料。JSON 导出包含联系人、互动、纪念日、往来账单、组织档案和组织经历；人物文档本身属于思源原生数据，不在 JSON 里。</p>
            <div class="rm-settings-actions">
                <button class="rm-btn" type="button" on:click={onExportVCard}>导出全部 vCard</button>
                <button class="rm-btn" type="button" on:click={onExportJson}>导出 JSON 备份</button>
                <button class="rm-btn" type="button" on:click={() => jsonInput?.click()}>检查 JSON 备份</button>
                <input bind:this={jsonInput} type="file" accept=".json,application/json" style="display:none" on:change={readJsonPreview} />
                <button class="rm-btn" type="button" on:click={onImport}>导入 vCard</button>
            </div>
            <div class="rm-settings-actions" style="margin-top:8px">
                <button class="rm-btn" type="button" on:click={onBackup} disabled={backupBusy}>{backupBusy ? "处理中…" : "备份到思源文档"}</button>
                <button class="rm-btn" type="button" on:click={onRestore} disabled={backupBusy}>从备份文档恢复</button>
            </div>
            <div class="rm-settings-actions" style="margin-top:8px">
                <button class="rm-btn" type="button" on:click={onSyncInteractionDocs} disabled={syncingInteractionDocs}>{syncingInteractionDocs ? "同步中…" : "同步互动到个人文档"}</button>
            </div>
            {#if jsonPreview}
                <div class="rm-json-preview" role="status" aria-live="polite">
                    <strong>{jsonFileName}：{jsonPreview.valid ? "结构有效" : "无法导入"}</strong>
                    {#if jsonPreview.exportedAt}<p class="rm-hint">导出时间：{jsonPreview.exportedAt}</p>{/if}
                    {#if jsonPreview.valid}
                        <p>联系人 {jsonPreview.counts.contacts} · 组织 {jsonPreview.counts.organizations} · 经历 {jsonPreview.counts.memberships} · 互动 {jsonPreview.counts.interactions} · 纪念日 {jsonPreview.counts.anniversaries} · 账单 {jsonPreview.counts.ledger}</p>
                    {:else}
                        <ul>{#each jsonPreview.errors as error}<li>{error}</li>{/each}</ul>
                    {/if}
                    {#each jsonPreview.warnings as warning}<p class="rm-hint">注意：{warning}</p>{/each}
                    <p class="rm-hint">当前仅校验文件结构，不会修改任何数据。</p>
                </div>
            {/if}
            <p class="rm-hint" style="margin-top:10px">互动、纪念日、账单、组织档案/经历与 Logo 会自动镜像到「人脉数据备份」文档。即使清理了插件私有数据，只要联系人文档、联系人总表数据库和这份备份文档还在，重装后选择原笔记本初始化，再从这里恢复，业务数据可以完整找回。主题偏好不在备份中。</p>
        </section>

        <section class="rm-panel">
            <h2>本人</h2>
            <p class="rm-desc">标记「我」以后，关系图谱会把你放在中心，联系人列表也会出现「我」标记。</p>
            <Select value={selfDocId} options={selfChoices} ariaLabel="本人" onchange={(next) => onSelfChange(contacts.find((contact) => contact.docId === next) ?? null)} />
            {#if selfDocId}
                <div class="rm-hint" style="margin-top:8px">已设置。取消后关系图谱恢复自由布局。</div>
            {/if}
        </section>

        <section class="rm-panel">
            <h2>提醒节奏</h2>
            <p class="rm-desc">控制首页“该联系了”和近期生日的窗口。只影响展示，不写数据库。</p>

            <div class="rm-inline-settings">
                <div class="rm-inline-field">
                    <label class="rm-label" for="rm-stale">多久没联系算“该联系了”</label>
                    <div class="rm-inline-control">
                        <input id="rm-stale" class="rm-input" type="number" min="1" max="3650" bind:value={staleDays} />
                        <span class="rm-hint">天</span>
                    </div>
                </div>
                <div class="rm-inline-field">
                    <label class="rm-label" for="rm-birthday-window">生日提醒窗口</label>
                    <div class="rm-inline-control">
                        <input id="rm-birthday-window" class="rm-input" type="number" min="1" max="365" bind:value={birthdayWindowDays} />
                        <span class="rm-hint">天</span>
                    </div>
                </div>
                <button class="rm-btn rm-btn-primary rm-inline-save" type="button" on:click={save} disabled={busy || !dirty}>{dirty ? "保存" : "已保存"}</button>
            </div>
        </section>

        <section class="rm-panel">
            <h2>界面语言</h2>
            <p class="rm-desc">切换中文 / English 界面。联系人姓名、地址、备注等用户数据不会被翻译。</p>
            <div class="rm-field">
                <label class="rm-label" for="rm-ui-language">界面语言</label>
                <Select id="rm-ui-language" value={language} options={languageChoices} ariaLabel="界面语言" onchange={(next) => onLanguageChange(next === "en" ? "en" : "zh")} />
            </div>
        </section>

        <section class="rm-panel">
            <h2>联系人卡片</h2>
            <p class="rm-desc">选择联系人卡片上展示的内容；姓名和头像是固定项。</p>
            <div class="rm-card-field-grid">
                {#each [
                    ["org", "单位 / 职位"],
                    ["phone", "电话"],
                    ["wechat", "微信"],
                    ["email", "邮箱"],
                    ["birthday", "生日"],
                    ["tags", "标签"],
                    ["group", "分组"],
                ] as [key, label] (key)}
                    <label class="rm-check">
                        <input type="checkbox" checked={cardFields[key as keyof ContactCardFields]} on:change={(event) => onCardFieldsChange({ ...cardFields, [key]: event.currentTarget.checked })} />
                        {label}
                    </label>
                {/each}
            </div>
        </section>

        <section class="rm-panel">
            <h2>地图定位</h2>
            <p class="rm-desc">选择打开地址时使用的地图服务。高德 Key 仅用于插件内的地址解析和精准选点，不影响外链地图提供商。</p>
            <div class="rm-field">
                <label class="rm-label" for="rm-map-provider">打开地图时使用</label>
                <Select id="rm-map-provider" value={mapProvider} options={mapChoices} ariaLabel="打开地图时使用" onchange={(next) => onMapProviderChange(next === "baidu" ? "baidu" : next === "google" ? "google" : "amap")} />
            </div>
            <div class="rm-field" style="margin-top:12px">
                <span class="rm-label">默认城区</span>
                <RegionPicker value={mapDefaultRegion} idPrefix="rm-map-default-region" onchange={onMapDefaultRegionChange} />
                <span class="rm-hint">地图页选择「默认城区」时只展示这个范围内的地址；可只选城市，也可继续选到区县。</span>
            </div>
            <p class="rm-desc" style="margin-top:12px">可选：填入高德 Web 服务 Key 后，地址查找会优先调用高德地理编码，门牌级定位更准确。Key 只保存在本地设置中。</p>
            <div class="rm-settings-row">
                <input class="rm-input" bind:value={amapKeyDraft} placeholder="高德 Web 服务 Key（可留空）" />
                <button class="rm-btn rm-btn-sm" type="button" on:click={() => onAmapKeyChange(amapKeyDraft)}>保存 Key</button>
            </div>
            <p class="rm-hint">在高德开放平台申请「Web 服务」类型的 Key，填写后无需再手动选点即可按地址定位。</p>
        </section>

        <section class="rm-panel">
            <h2>主题颜色</h2>
            <p class="rm-desc">选择界面的主色系，设置会随界面偏好一起保存。</p>
            <div class="rm-theme-choices">
                {#each THEME_OPTIONS as option (option.value)}
                    <button class="rm-theme-choice {themeColor === option.value ? 'active' : ''}" type="button" on:click={() => onThemeChange(option.value)}>
                        <span class="rm-theme-swatch {option.value}" aria-hidden="true"></span>
                        <span class="rm-theme-choice-text">
                            <strong>{option.label}</strong>
                            <small>{option.desc}</small>
                        </span>
                    </button>
                {/each}
            </div>
        </section>

        <section class="rm-panel">
            <h2>关于</h2>
            <p class="rm-desc">Mankeep · 一个轻量的思源联系人管理插件。</p>
            <dl class="rm-kv">
                <dt>版本</dt><dd>1.1.13</dd>
                <dt>模型</dt><dd>一人一文档 + 原生数据库</dd>
            </dl>
            <p class="rm-hint">插件不发送遥测。</p>
            <div class="rm-settings-actions" style="margin-top:8px">
                <button class="rm-btn rm-btn-sm" type="button" on:click={copyDiagnostics}>复制诊断信息</button>
            </div>
            {#if diagnosticCopied}<span class="rm-hint">诊断信息已复制</span>{/if}
            {#if diagnosticCopyError}<span class="rm-hint">复制失败，请手动选中复制或使用 HTTPS 打开</span>{/if}
        </section>
    </div>
</div>

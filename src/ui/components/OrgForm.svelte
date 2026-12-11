<script lang="ts">
    import { tick } from "svelte";
    import type { OrgKind, Organization, OrganizationInput } from "../../types";
    import { ORG_KINDS } from "../../services/organizations";
    import { mapMarkerUrl, mapProviderLabel } from "../../services/geocode";
    import type { MapProvider } from "../../services/data";
    import MapPicker from "./MapPicker.svelte";
    import Select from "./Select.svelte";

    export let organization: Organization | null = null;
    export let mapProvider: MapProvider = "amap";
    export let busy = false;
    export let error = "";
    export let onSave: (patch: OrganizationInput) => void = () => {};
    export let onCancel: () => void = () => {};
    export let onDirtyChange: (dirty: boolean) => void = () => {};

    let name = organization?.name ?? "";
    let shortName = organization?.shortName ?? "";
    let kind: OrgKind = organization?.kind ?? "company";
    let address = organization?.address ?? "";
    let mapLng = organization?.mapLng;
    let mapLat = organization?.mapLat;
    let mapAddress = organization?.mapAddress ?? "";
    let mapPickerOpen = false;
    let note = organization?.note ?? "";
    let logo = organization?.logo ?? "";
    let foundedAt = organization?.foundedAt ?? "";
    let registeredAddress = organization?.registeredAddress ?? "";
    let legalRepresentative = organization?.legalRepresentative ?? "";
    let website = organization?.website ?? "";
    let registeredCapital = organization?.registeredCapital ?? "";
    let paidInCapital = organization?.paidInCapital ?? "";
    let departments = [...(organization?.departments ?? [])];
    let newDepartment = "";
    let editingDepartment = "";
    let editingDepartmentValue = "";
    let departmentInput: HTMLInputElement | null = null;
    let departmentRenames: Record<string, string> = {};
    let localError = "";
    let logoBusy = false;
    let coordText = "";
    $: coordText = mapLng !== undefined && mapLat !== undefined ? `${mapLng.toFixed(6)}, ${mapLat.toFixed(6)}` : "";
    const kindChoices = ORG_KINDS.map((option) => ({ value: option.value, label: option.label }));

    function applyCoordinateText(text: string) {
        const numbers = (text.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
        if (numbers.length < 2 || !Number.isFinite(numbers[0]) || !Number.isFinite(numbers[1])) {
            localError = "经纬度格式应为：经度, 纬度，例如 120.1898, 30.1964";
            return;
        }
        const [lng, lat] = numbers;
        if (lng < -180 || lng > 180 || lat < -90 || lat > 90) {
            localError = "经纬度超出有效范围";
            return;
        }
        mapLng = lng;
        mapLat = lat;
        mapAddress = address.trim();
        localError = "";
    }
    let lastDirty = false;

    function snapshot(state: Record<string, unknown>): string {
        return JSON.stringify(state);
    }

    const initialSnapshot = snapshot({
        name, shortName, kind, address, mapLng, mapLat, mapAddress, note, logo, foundedAt, registeredAddress,
        legalRepresentative, website, registeredCapital, paidInCapital, departments, newDepartment: "",
        pendingDepartmentEdit: "",
    });

    $: {
        // 显式把字段放进参数，Svelte 才能追踪组织表单的未保存状态。
        const dirty = snapshot({
            name, shortName, kind, address, mapLng, mapLat, mapAddress, note, logo, foundedAt, registeredAddress,
            legalRepresentative, website, registeredCapital, paidInCapital, departments, newDepartment,
            pendingDepartmentEdit: editingDepartment && editingDepartmentValue.trim() !== editingDepartment ? editingDepartmentValue : "",
        }) !== initialSnapshot;
        if (dirty !== lastDirty) {
            lastDirty = dirty;
            onDirtyChange(dirty);
        }
    }

    function compress(file: File): Promise<string> {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onerror = () => reject(new Error("读取图片失败"));
            reader.onload = () => {
                const image = new Image();
                image.onerror = () => reject(new Error("无法识别这张图片"));
                image.onload = () => {
                    const size = 256;
                    const canvas = document.createElement("canvas");
                    canvas.width = size;
                    canvas.height = size;
                    const context = canvas.getContext("2d");
                    if (!context) {
                        reject(new Error("无法处理图片"));
                        return;
                    }
                    const scale = Math.max(size / image.width, size / image.height);
                    const width = image.width * scale;
                    const height = image.height * scale;
                    context.drawImage(image, (size - width) / 2, (size - height) / 2, width, height);
                    resolve(canvas.toDataURL("image/png"));
                };
                image.src = String(reader.result ?? "");
            };
            reader.readAsDataURL(file);
        });
    }

    async function chooseLogo(event: Event) {
        const input = event.currentTarget as HTMLInputElement;
        const file = input.files?.[0];
        if (!file) return;
        localError = "";
        if (!file.type.startsWith("image/")) {
            localError = "请选择图片文件";
            return;
        }
        if (file.size > 8 * 1024 * 1024) {
            localError = "图片不能超过 8 MB";
            return;
        }
        logoBusy = true;
        try {
            logo = await compress(file);
        } catch (error) {
            localError = error instanceof Error ? error.message : String(error);
        } finally {
            logoBusy = false;
            input.value = "";
        }
    }

    function addDepartment() {
        const value = newDepartment.trim();
        if (!value) return;
        if (!departments.includes(value)) departments = [...departments, value];
        newDepartment = "";
    }

    function removeDepartment(value: string) {
        departments = departments.filter((item) => item !== value);
        if (editingDepartment === value) editingDepartment = "";
        delete departmentRenames[value];
    }

    async function startEditDepartment(value: string) {
        editingDepartment = value;
        editingDepartmentValue = value;
        localError = "";
        await tick();
        departmentInput?.focus();
        departmentInput?.select();
    }

    function saveDepartmentEdit() {
        const oldValue = editingDepartment;
        const nextValue = editingDepartmentValue.trim();
        if (!nextValue) {
            localError = `${kind === "school" ? "院系" : "部门"}名称不能为空`;
            return;
        }
        if (nextValue !== oldValue && departments.includes(nextValue)) {
            localError = `${kind === "school" ? "院系" : "部门"}名称已存在`;
            return;
        }
        if (nextValue !== oldValue) {
            departments = departments.map((item) => item === oldValue ? nextValue : item);
            departmentRenames[oldValue] = nextValue;
        }
        editingDepartment = "";
        editingDepartmentValue = "";
        localError = "";
    }

    function commitPendingDepartment(): boolean {
        if (!editingDepartment) return true;
        const oldValue = editingDepartment;
        const nextValue = editingDepartmentValue.trim();
        if (!nextValue) {
            localError = `${kind === "school" ? "院系" : "部门"}名称不能为空`;
            return false;
        }
        if (nextValue !== oldValue && departments.includes(nextValue)) {
            localError = `${kind === "school" ? "院系" : "部门"}名称已存在`;
            return false;
        }
        if (nextValue !== oldValue) {
            departments = departments.map((item) => item === oldValue ? nextValue : item);
            departmentRenames[oldValue] = nextValue;
        }
        editingDepartment = "";
        editingDepartmentValue = "";
        return true;
    }

    async function submit() {
        localError = "";
        if (!commitPendingDepartment()) return;
        if (!name.trim()) {
            localError = "组织名称不能为空";
            return;
        }
        if (logoBusy) {
            localError = "正在处理 Logo，请稍候";
            return;
        }
        onSave({
            name: name.trim(),
            shortName: shortName.trim(),
            kind,
            address: address.trim(),
            mapLng,
            mapLat,
            mapAddress,
            note: note.trim(),
            logo,
            foundedAt,
            registeredAddress: registeredAddress.trim(),
            legalRepresentative: legalRepresentative.trim(),
            website: website.trim(),
            registeredCapital: registeredCapital.trim(),
            paidInCapital: paidInCapital.trim(),
            departments,
            departmentRenames,
        });
    }
</script>

<form id="rm-org-form" on:submit|preventDefault={submit}>
    {#if localError}<div class="rm-error">{localError}</div>{/if}
    {#if error}<div class="rm-error">{error}</div>{/if}

    <div class="rm-form-grid">
        <div class="rm-field">
            <label class="rm-label" for="rm-org-name">组织名称<span class="req">*</span></label>
            <input id="rm-org-name" class="rm-input" bind:value={name} placeholder="例如：示例科技 / 某某大学 / 摄影协会" />
        </div>
        <div class="rm-field">
            <label class="rm-label" for="rm-org-short">简称</label>
            <input id="rm-org-short" class="rm-input" bind:value={shortName} placeholder="例如：示例科技 / 实验中学" />
            <span class="rm-hint">用于关系图谱节点和紧凑卡片，可留空</span>
        </div>
        <div class="rm-field">
            <label class="rm-label" for="rm-org-kind">类型</label>
            <Select id="rm-org-kind" value={kind} options={kindChoices} ariaLabel="类型" onchange={(next) => (kind = next as OrgKind)} />
        </div>
        {#if kind === "company"}
            <div class="rm-field">
                <label class="rm-label" for="rm-org-founded">成立时间</label>
                <input id="rm-org-founded" class="rm-input" type="date" bind:value={foundedAt} />
            </div>
        {/if}
        {#if kind === "school"}
            <div class="rm-field">
                <label class="rm-label" for="rm-org-website-school">官网</label>
                <input id="rm-org-website-school" class="rm-input" type="text" inputmode="url" bind:value={website} placeholder="https://…" />
                <span class="rm-hint">学校官网，可留空。</span>
            </div>
        {/if}
        {#if kind === "company"}
            <div class="rm-field">
                <label class="rm-label" for="rm-org-capital">注册资本（万元）</label>
                <input id="rm-org-capital" class="rm-input" type="text" inputmode="decimal" bind:value={registeredCapital} placeholder="例如：500" />
                <span class="rm-hint">以万元为单位，可留空。</span>
            </div>
            <div class="rm-field">
                <label class="rm-label" for="rm-org-paid-capital">实缴资本（万元）</label>
                <input id="rm-org-paid-capital" class="rm-input" type="text" inputmode="decimal" bind:value={paidInCapital} placeholder="例如：300" />
                <span class="rm-hint">以万元为单位，可留空。</span>
            </div>
            <div class="rm-field">
                <label class="rm-label" for="rm-org-legal">法人</label>
                <input id="rm-org-legal" class="rm-input" bind:value={legalRepresentative} placeholder="法定代表人" />
            </div>
            <div class="rm-field">
                <label class="rm-label" for="rm-org-website">网址</label>
                <input id="rm-org-website" class="rm-input" type="text" inputmode="url" bind:value={website} placeholder="https://…" />
            </div>
            <div class="rm-field full">
                <label class="rm-label" for="rm-org-registered-address">注册地址</label>
                <input id="rm-org-registered-address" class="rm-input" bind:value={registeredAddress} placeholder="营业执照上的注册地址" />
            </div>
        {/if}
        {#if kind === "company" || kind === "school"}
            <div class="rm-field full">
                <span class="rm-label">{kind === "school" ? "院系" : "部门"}</span>
                <div class="rm-department-add">
                    <input
                        id="rm-org-department"
                        class="rm-input"
                        bind:value={newDepartment}
                        placeholder={kind === "school" ? "例如：计算机学院 / 教务处 / 医学院" : "例如：产品部 / 研发中心 / 财务部"}
                        on:keydown={(event) => { if (event.key === "Enter") { event.preventDefault(); addDepartment(); } }}
                    />
                    <button class="rm-btn" type="button" on:click={addDepartment} disabled={!newDepartment.trim()}>添加{kind === "school" ? "院系" : "部门"}</button>
                </div>
                {#if departments.length}
                    <div class="rm-department-chips">
                        {#each departments as department (department)}
                            {#if editingDepartment === department}
                                <span class="rm-department-chip editing">
                                    <input
                                        class="rm-department-edit-input"
                                        bind:this={departmentInput}
                                        bind:value={editingDepartmentValue}
                                        aria-label={`编辑${kind === "school" ? "院系" : "部门"} ${department}`}
                                        on:keydown={(event) => {
                                            if (event.key === "Enter") {
                                                event.preventDefault();
                                                event.stopPropagation();
                                                saveDepartmentEdit();
                                            }
                                            if (event.key === "Escape") {
                                                event.preventDefault();
                                                event.stopPropagation();
                                                editingDepartment = "";
                                                editingDepartmentValue = "";
                                            }
                                        }}
                                        on:blur={() => {
                                            // 没有改动时，失焦直接退出编辑，不必再按 Enter。
                                            if (editingDepartmentValue.trim() === editingDepartment) {
                                                editingDepartment = "";
                                                editingDepartmentValue = "";
                                            }
                                        }}
                                    />
                                    <button type="button" aria-label="保存名称" title="保存" on:click={saveDepartmentEdit}>
                                        <svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 4 4L19 6"/></svg>
                                    </button>
                                    <button type="button" aria-label="取消编辑" title="取消" on:click={() => { editingDepartment = ""; editingDepartmentValue = ""; }}>
                                        <svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>
                                    </button>
                                </span>
                            {:else}
                                <span class="rm-department-chip">
                                    <button class="rm-department-name" type="button" title={`点击编辑${kind === "school" ? "院系" : "部门"}名称`} on:click={() => startEditDepartment(department)}>
                                        {department}
                                        <svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>
                                    </button>
                                    <button type="button" aria-label={`移除 ${department}`} title={`移除 ${department}`} on:click={() => removeDepartment(department)}>
                                        <svg viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>
                                    </button>
                                </span>
                            {/if}
                        {/each}
                    </div>
                {/if}
                <span class="rm-hint">添加后，在组织经历里可以直接选择{kind === "school" ? "院系" : "部门"}。</span>
            </div>
        {/if}
        <div class="rm-field full">
            <label class="rm-label" for="rm-org-address">{kind === "company" ? "办公地址" : "地址"}</label>
            <input id="rm-org-address" class="rm-input" bind:value={address} placeholder={kind === "company" ? "日常办公地址，例如：北京市海淀区…" : "例如：北京市海淀区… / 某校区 / 某园区"} />
            <span class="rm-hint">可选，方便拜访、寄送或地图查找。</span>
            <div class="rm-geo-box">
                <div class="rm-geo-row">
                    <button class="rm-btn rm-btn-sm rm-btn-primary" type="button" on:click={() => (mapPickerOpen = true)}>精准选点</button>
                    {#if mapLng !== undefined && mapLat !== undefined}
                        <span class="rm-hint">已生成坐标：{mapLng.toFixed(6)}, {mapLat.toFixed(6)}</span>
                        <a class="rm-link" href={mapMarkerUrl(mapProvider, { lng: mapLng, lat: mapLat })} target="_blank" rel="noopener noreferrer">{mapProviderLabel(mapProvider)}查看</a>
                        {#if address.trim() && mapAddress !== address.trim()}
                            <span class="rm-hint">地址已修改，坐标仍保留；可重新选点或清除。</span>
                        {/if}
                    {:else}
                        <span class="rm-hint">尚未生成坐标</span>
                    {/if}
                </div>
                <div class="rm-geo-coord-row">
                    <input class="rm-input rm-coord-input" value={coordText} placeholder="粘贴经纬度：经度, 纬度" on:change={(event) => applyCoordinateText(event.currentTarget.value)} />
                    {#if coordText}
                        <button class="rm-btn rm-btn-sm rm-btn-ghost" type="button" on:click={() => { mapLng = undefined; mapLat = undefined; mapAddress = ""; }}>清除坐标</button>
                    {/if}
                </div>
                <span class="rm-hint">可从高德地图右键复制「经度, 纬度」后直接粘贴；和精准选点二选一即可。</span>
            </div>
        </div>
        <div class="rm-field full">
            <span class="rm-label">Logo</span>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
                {#if logo}
                    <img class="rm-org-logo" src={logo} alt="组织 Logo" />
                {:else}
                    <div class="rm-org-mark" style="width:40px;height:40px;font-size:15px">{name.slice(0, 1) || "组"}</div>
                {/if}
                <label class="rm-btn rm-btn-sm" style="margin:0">
                    {logoBusy ? "处理中…" : logo ? "更换" : "上传"}
                    <input type="file" accept="image/*" hidden on:change={chooseLogo} disabled={logoBusy || busy} />
                </label>
                {#if logo}
                    <button class="rm-btn rm-btn-sm rm-btn-ghost" type="button" on:click={() => (logo = "")} disabled={logoBusy || busy}>移除</button>
                {/if}
            </div>
        </div>
        <div class="rm-field full">
            <label class="rm-label" for="rm-org-note">备注</label>
            <textarea id="rm-org-note" class="rm-textarea" bind:value={note} placeholder="业务、共同背景、联系方式…"></textarea>
        </div>
    </div>

    {#if mapPickerOpen}
        <MapPicker
            {address}
            initialLng={mapLng}
            initialLat={mapLat}
            onClose={() => (mapPickerOpen = false)}
            onPick={(point) => {
                mapLng = point.lng;
                mapLat = point.lat;
                mapAddress = address.trim();
                mapPickerOpen = false;
            }}
        />
    {/if}
</form>

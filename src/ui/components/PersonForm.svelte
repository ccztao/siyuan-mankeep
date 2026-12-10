<script lang="ts">
    import type { Contact, ContactDraft } from "../../types";
    import type { KernelDoc } from "../../api/kernel";
    import { GROUP_OPTIONS } from "../../domain/fields";
    import { validateDraft } from "../../domain/person";
    import Avatar from "./Avatar.svelte";
    import MapPicker from "./MapPicker.svelte";
    import RegionPicker from "./RegionPicker.svelte";
    import Select from "./Select.svelte";
    import { mapMarkerUrl, mapProviderLabel } from "../../services/geocode";
    import type { MapProvider } from "../../services/data";

    export let draft: ContactDraft;
    export let mapProvider: MapProvider = "amap";
    export let editing = false;
    export let contacts: Contact[] = [];
    export let duplicates: KernelDoc[] = [];
    export let excludeItemId = "";
    export let busy = false;
    export let serverError = "";
    export let onSave: (draft: ContactDraft) => void = () => {};
    export let onCancel: () => void = () => {};
    export let onCheckName: (name: string) => void = () => {};
    export let onDirtyChange: (dirty: boolean) => void = () => {};

    let form: ContactDraft = { ...draft, tags: [...draft.tags], relatedItemIds: [...draft.relatedItemIds] };
    let tagsText = draft.tags.join(", ");
    let errors: string[] = [];
    let pickerQuery = "";
    let lastDirty = false;
    let mapPickerOpen = false;
    let photoBusy = false;
    let homeCoordText = "";
    $: homeCoordText = form.homeLng !== undefined && form.homeLat !== undefined ? `${form.homeLng.toFixed(6)}, ${form.homeLat.toFixed(6)}` : "";

    function applyHomeCoordinateText(text: string) {
        const numbers = (text.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
        if (numbers.length < 2 || !Number.isFinite(numbers[0]) || !Number.isFinite(numbers[1])) {
            errors = ["经纬度格式应为：经度, 纬度，例如 120.1898, 30.1964"];
            return;
        }
        const [lng, lat] = numbers;
        if (lng < -180 || lng > 180 || lat < -90 || lat > 90) {
            errors = ["经纬度超出有效范围"];
            return;
        }
        form.homeLng = lng;
        form.homeLat = lat;
        form.homeMapAddress = form.address.trim();
        errors = [];
    }

    const groupChoices = [{ value: "", label: "未分组" }, ...GROUP_OPTIONS.map((option) => ({ value: option, label: option }))];

    function compressPhoto(file: File): Promise<string> {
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
                    if (!context) { reject(new Error("无法处理图片")); return; }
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

    async function choosePhoto(event: Event) {
        const input = event.currentTarget as HTMLInputElement;
        const file = input.files?.[0];
        if (!file) return;
        if (!file.type.startsWith("image/")) { errors = ["请选择图片文件"]; return; }
        if (file.size > 8 * 1024 * 1024) { errors = ["图片不能超过 8 MB"]; return; }
        photoBusy = true;
        try {
            form.photo = await compressPhoto(file);
        } catch (error) {
            errors = [error instanceof Error ? error.message : String(error)];
        } finally {
            photoBusy = false;
            input.value = "";
        }
    }
    $: addressOptions = [...new Map(contacts
        .filter((contact) => contact.address.trim())
        .map((contact) => [contact.address.trim().toLowerCase(), {
            address: contact.address.trim(),
            lng: contact.homeLng,
            lat: contact.homeLat,
        }])).values()];

    function useExistingAddress(value: string) {
        const target = value.trim().toLowerCase();
        const match = addressOptions.find((option) => option.address.toLowerCase() === target);
        if (!match) {
            if (form.homeMapAddress && form.homeMapAddress !== value.trim()) {
                form.homeLng = undefined;
                form.homeLat = undefined;
                form.homeMapAddress = undefined;
            }
            return;
        }
        if (typeof match.lng === "number" && typeof match.lat === "number") {
            form.homeLng = match.lng;
            form.homeLat = match.lat;
            form.homeMapAddress = match.address;
        } else if (form.homeMapAddress !== match.address) {
            form.homeLng = undefined;
            form.homeLat = undefined;
            form.homeMapAddress = undefined;
        }
    }

    function snapshot(value: ContactDraft, tags: string): string {
        return JSON.stringify({ ...value, tags, relatedItemIds: [...value.relatedItemIds] });
    }

    const initialSnapshot = snapshot(draft, draft.tags.join(", "));

    $: otherContacts = contacts.filter((contact) => contact.itemId !== excludeItemId);
    $: filteredContacts = otherContacts.filter((contact) => {
        const value = pickerQuery.trim().toLowerCase();
        if (!value) return true;
        return contact.name.toLowerCase().includes(value) || contact.group.toLowerCase().includes(value) || contact.org.toLowerCase().includes(value);
    });
    $: selectedRelated = form.relatedItemIds
        .map((itemId) => contacts.find((contact) => contact.itemId === itemId))
        .filter((contact): contact is Contact => Boolean(contact));

    $: {
        const dirty = snapshot(form, tagsText) !== initialSnapshot;
        if (dirty !== lastDirty) {
            lastDirty = dirty;
            onDirtyChange(dirty);
        }
    }

    function toggleRelated(itemId: string) {
        if (form.relatedItemIds.includes(itemId)) form.relatedItemIds = form.relatedItemIds.filter((id) => id !== itemId);
        else form.relatedItemIds = [...form.relatedItemIds, itemId];
    }

    function submit() {
        form.tags = tagsText.split(/[,，、]/).map((tag) => tag.trim()).filter(Boolean);
        form.name = form.name.trim();
        errors = validateDraft(form);
        if (errors.length) return;
        onSave({ ...form, tags: [...form.tags], relatedItemIds: [...form.relatedItemIds] });
    }
</script>

<form id="rm-person-form" on:submit|preventDefault={submit}>
    {#if errors.length}
        <div class="rm-error">{errors.join("\n")}</div>
    {/if}
    {#if serverError}
        <div class="rm-error">{serverError}</div>
    {/if}
    {#if duplicates.length && !editing}
        <div class="rm-warning">
            已有同名文档：{duplicates.map((doc) => doc.content).join("、")}。继续创建会得到两个同名人物；建议先打开原文档确认。
        </div>
    {/if}

    <div class="rm-person-photo-row">
        <Avatar name={form.name || "?"} group={form.group} photo={form.photo} size="lg" />
        <div class="rm-person-photo-actions">
            <span class="rm-hint" style="flex-basis:100%">联系人照片</span>
            <label class="rm-btn rm-btn-sm" style="cursor:pointer">
                {photoBusy ? "处理中…" : form.photo ? "更换照片" : "上传照片"}
                <input type="file" accept="image/*" hidden on:change={choosePhoto} disabled={photoBusy || busy} />
            </label>
            {#if form.photo}
                <button class="rm-btn rm-btn-sm rm-btn-ghost" type="button" on:click={() => (form.photo = "")} disabled={photoBusy || busy}>移除照片</button>
            {/if}
        </div>
    </div>

    <div class="rm-form-grid">
        <div class="rm-field">
            <label class="rm-label" for="rm-name">姓名<span class="req">*</span></label>
            <input id="rm-name" class="rm-input" bind:value={form.name} on:blur={() => onCheckName(form.name)} placeholder="例如：张三" autocomplete="off" />
        </div>
        <div class="rm-field">
            <label class="rm-label" for="rm-english-name">英文名</label>
            <input id="rm-english-name" class="rm-input" bind:value={form.englishName} placeholder="例如：David / Wang Lei" />
        </div>

        <div class="rm-field">
            <label class="rm-label" for="rm-phone">电话</label>
            <input id="rm-phone" class="rm-input" bind:value={form.phone} placeholder="手机或座机" />
        </div>
        <div class="rm-field">
            <label class="rm-label" for="rm-email">邮箱</label>
            <input id="rm-email" class="rm-input" bind:value={form.email} placeholder="name@example.com" />
        </div>

        <div class="rm-field">
            <label class="rm-label" for="rm-wechat">微信</label>
            <input id="rm-wechat" class="rm-input" bind:value={form.wechat} placeholder="微信号" />
        </div>

        <div class="rm-field">
            <label class="rm-label" for="rm-title">职务 / 专业</label>
            <input id="rm-title" class="rm-input" bind:value={form.title} placeholder="例如：工程师" />
        </div>

        <div class="rm-field">
            <label class="rm-label" for="rm-group">分组</label>
            <Select id="rm-group" value={form.group} options={groupChoices} ariaLabel="分组" onchange={(next) => (form.group = next)} />
        </div>
        <div class="rm-field">
            <label class="rm-label" for="rm-tags">标签</label>
            <input id="rm-tags" class="rm-input" bind:value={tagsText} placeholder="用逗号分隔，例如：大学, 摄影" />
        </div>

        <div class="rm-field">
            <label class="rm-label" for="rm-birthday">生日</label>
            <div class="rm-date-control">
                <input id="rm-birthday" class="rm-input rm-date-input" type="date" bind:value={form.birthday} />
                <button
                    class="rm-date-mode {form.isLunar ? 'active' : ''}"
                    type="button"
                    aria-pressed={form.isLunar}
                    title={form.isLunar ? "当前按农历解释，点击切换到公历" : "当前按公历解释，点击切换到农历"}
                    on:click={() => (form.isLunar = !form.isLunar)}
                >{form.isLunar ? "农历" : "公历"}</button>
            </div>
            <span class="rm-hint">{form.isLunar ? "月份和日期按农历解释；年份用于生日和年龄。" : "点击右侧「公历」可切换为农历生日。"}</span>
        </div>

        <div class="rm-field">
            <label class="rm-label" for="rm-relationship">与我的关系</label>
            <input id="rm-relationship" class="rm-input" bind:value={form.relationship} placeholder="如何称呼，例如：爸爸、大学室友、王总" />
        </div>

        <div class="rm-field">
            <span class="rm-label">籍贯</span>
            <RegionPicker value={form.nativePlace} idPrefix="rm-native-place" onchange={(value) => (form.nativePlace = value)} />
        </div>
        <div class="rm-field">
            <span class="rm-label">所在城市</span>
            <RegionPicker value={form.city} idPrefix="rm-city" onchange={(value) => (form.city = value)} />
        </div>
        <div class="rm-field full">
            <label class="rm-label" for="rm-financial">财务状况</label>
            <input id="rm-financial" class="rm-input" bind:value={form.financial} placeholder="例如：宽裕 / 稳健 / 需留意" />
            <span class="rm-hint">仅保存在本地数据库。</span>
        </div>

        <div class="rm-field full">
            <label class="rm-label" for="rm-address">家庭住址</label>
            <input id="rm-address" class="rm-input" bind:value={form.address} list="rm-home-address-options" on:input={(event) => useExistingAddress(event.currentTarget.value)} placeholder="例如：北京市海淀区…（可选）" />
            <datalist id="rm-home-address-options">
                {#each addressOptions as option (option.address)}
                    <option value={option.address}></option>
                {/each}
            </datalist>
            <span class="rm-hint">可直接选择已有家庭地址；相同地址的联系人会共用一次选点坐标。</span>
            <div class="rm-geo-box">
                <div class="rm-geo-row">
                    <button class="rm-btn rm-btn-sm rm-btn-primary" type="button" on:click={() => (mapPickerOpen = true)}>精准选点</button>
                    {#if form.homeLng !== undefined && form.homeLat !== undefined && form.homeMapAddress === form.address.trim()}
                        <span class="rm-hint">已生成坐标：{form.homeLng.toFixed(6)}, {form.homeLat.toFixed(6)}</span>
                        <a class="rm-link" href={mapMarkerUrl(mapProvider, { lng: form.homeLng, lat: form.homeLat })} target="_blank" rel="noopener noreferrer">{mapProviderLabel(mapProvider)}查看</a>
                    {:else}
                        <span class="rm-hint">尚未生成坐标</span>
                    {/if}
                </div>
                <div class="rm-geo-coord-row">
                    <input class="rm-input rm-coord-input" value={homeCoordText} placeholder="粘贴经纬度：经度, 纬度" on:change={(event) => applyHomeCoordinateText(event.currentTarget.value)} />
                    {#if homeCoordText}
                        <button class="rm-btn rm-btn-sm rm-btn-ghost" type="button" on:click={() => { form.homeLng = undefined; form.homeLat = undefined; form.homeMapAddress = undefined; }}>清除坐标</button>
                    {/if}
                </div>
                <span class="rm-hint">可从高德地图右键复制「经度, 纬度」后直接粘贴；和精准选点二选一即可。</span>
            </div>
        </div>

        <div class="rm-field full">
            <label class="rm-label" for="rm-hobbies">兴趣爱好</label>
            <input id="rm-hobbies" class="rm-input" bind:value={form.hobbies} placeholder="例如：徒步、摄影、围棋、红酒" />
        </div>

        <div class="rm-field full">
            <label class="rm-label" for="rm-taboos">禁忌 / 过敏</label>
            <input id="rm-taboos" class="rm-input" bind:value={form.taboos} placeholder="例如：花生过敏、不吃辣、忌酒" />
            <span class="rm-hint">用于提醒自己，避免点错菜或送错礼。</span>
        </div>

        <div class="rm-field">
            <label class="rm-label" for="rm-car-brand">车辆品牌</label>
            <input id="rm-car-brand" class="rm-input" bind:value={form.carBrand} placeholder="例如：沃尔沃 XC60" />
        </div>
        <div class="rm-field">
            <label class="rm-label" for="rm-car-plate">车牌号</label>
            <input id="rm-car-plate" class="rm-input" bind:value={form.carPlate} placeholder="例如：浙A·12345" />
        </div>

        <div class="rm-field full">
            <label class="rm-label" for="rm-note">备注</label>
            <textarea id="rm-note" class="rm-textarea" bind:value={form.note} placeholder="喜好、忌讳、共同经历、下次可以聊什么…"></textarea>
        </div>

        <div class="rm-field full">
            <span class="rm-label">相关人</span>
            {#if selectedRelated.length}
                <div class="rm-chips" style="margin-bottom:6px">
                    {#each selectedRelated as contact (contact.itemId)}
                        <button type="button" class="rm-chip primary" style="border:0;cursor:pointer" on:click={() => toggleRelated(contact.itemId)}>
                            {contact.name} ×
                        </button>
                    {/each}
                </div>
            {/if}
            <input class="rm-input" bind:value={pickerQuery} placeholder="搜索并添加相关人…" style="margin-bottom:6px" />
            <div class="rm-picker">
                {#if filteredContacts.length === 0}
                    <span class="rm-picker-empty">没有可选的联系人</span>
                {:else}
                    {#each filteredContacts as contact (contact.itemId)}
                        <button type="button" class="rm-picker-item {form.relatedItemIds.includes(contact.itemId) ? 'active' : ''}" on:click={() => toggleRelated(contact.itemId)}>
                            <Avatar name={contact.name} group={contact.group} photo={contact.photo} size="sm" />
                            {contact.name}
                        </button>
                    {/each}
                {/if}
            </div>
            <span class="rm-hint">关系会写入数据库的双向 relation 字段，也会出现在关系图谱里。</span>
        </div>
    </div>

    {#if mapPickerOpen}
        <MapPicker
            address={form.address}
            initialLng={form.homeLng}
            initialLat={form.homeLat}
            onClose={() => (mapPickerOpen = false)}
            onPick={(point) => {
                form.homeLng = point.lng;
                form.homeLat = point.lat;
                form.homeMapAddress = form.address.trim();
                mapPickerOpen = false;
            }}
        />
    {/if}
</form>

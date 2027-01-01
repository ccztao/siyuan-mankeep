<script lang="ts">
    import { onMount, onDestroy, tick } from "svelte";
    import { openTab, type Plugin } from "siyuan";
    import { Building2, CalendarDays, Home, Map as MapIcon, Network, Plus, Search, Settings, Users } from "@lucide/svelte";
    import type {
        Anniversary, AnniversaryInfo, AnniversaryStore, Contact, ContactDraft, ContactsSettings,
        InteractionStore, LedgerCategory, LedgerDirection, LedgerEntry, LedgerStore, OrgKind,
        OrgMembership, OrgMembershipStatus, Organization, OrganizationInput, ToastKind, ToastMessage, WorkbenchView,
    } from "../types";
    import type { KernelDoc } from "../api/kernel";
    import { renameNotebook } from "../api/kernel";
    import { checkWorkspace, type WorkspaceHealth } from "../services/workspace";
    import { ensureWorkspace } from "./workbench/workspaceBoot";
    import { persistDiagnostics, recordDiagnostic, restoreDiagnostics } from "../services/diagnostics";
    import { forgetStoreRevision, isStorageConflict } from "../services/storageQueue";
    import { buildBackupPayload } from "./workbench/backupPayload";
    import { mergeRestoredSettings } from "./workbench/restoreSettings";
    import { downloadJsonExport, downloadVCard } from "./workbench/exporting";
    import { interactionNoteWithoutMentions } from "./workbench/interactionNote";
    import { isSearchableView, topSearchPlaceholder as getTopSearchPlaceholder, topSearchValue as getTopSearchValue } from "./workbench/topSearch";
    import { VIEW_TITLES } from "./workbench/viewTitles";
    import { loadSettings, saveSettings, loadInteractions, saveInteractions, loadUiPreferences, saveUiPreferences, type ThemeColor, type MapProvider, type UiLanguage, type ContactCardFields, DEFAULT_CARD_FIELDS } from "../services/data";
    import { createContact, deleteContact, loadContacts, previewName, updateContact } from "../services/contacts";
    import { addInteraction, newInteractionId, removeInteraction, updateInteraction, interactionsOf, recentContacts, staleContacts } from "../services/interactions";
    import {
        addMemberships, createOrganization, isActiveStatus, loadMembershipStore, loadOrganizationLogos, loadOrganizationStore, reconcilePrimaryOrgs,
        removeMembership, removeMembershipsForPerson, removeMembershipsForOrg, removeOrganization,
        renameMembershipDepartments, saveMembershipStore, saveOrganizationStore, syncLegacyMemberships, syncOrganizations,
        updateMembership, updateOrganizationMeta,
    } from "../services/organizations";
    import { backupDiffDetails, backupDiffSummary, backupSummary, ensureBackup, readBackup, writeBackup, type BackupPayload } from "../services/backup";
    import { EMPTY_HOME_GEO, loadHomeGeo, normalizeHomeAddress, saveHomeGeo, withHomeGeo, type HomeGeoStore } from "../services/homeGeo";
    import { syncAllInteractionDocs, syncInteractionDoc } from "../services/interactionDocs";
    import { loadBacklinkCounts, type BacklinkDetail } from "../services/backlinks";
    import { loadContactPhotos, saveContactPhotos, type ContactPhotoStore } from "../services/contactPhotos";
    import { setLanguage as applyUiLanguage } from "../i18n";
    import {
        addAnniversary, anniversariesForPerson, loadAnniversaryStore, nextAnniversary,
        removeAnniversary, saveAnniversaryStore, updateAnniversary, upcomingAnniversaries,
    } from "../services/anniversaries";
    import {
        addLedgerEntry, ledgerForPerson, loadLedgerStore, removeLedgerEntry, saveLedgerStore,
        setLedgerSettled, updateLedgerEntry,
    } from "../services/ledger";
    import { upcomingBirthdays } from "../domain/birthday";
    import { contactMatches, contactToDraft, emptyDraft, sortContacts } from "../domain/person";
    import { todayString } from "../domain/format";
    import Wizard from "./Wizard.svelte";
    import { migrateLegacyData } from "../services/migrate";
    import HomeView from "./views/HomeView.svelte";
    import CalendarView from "./views/CalendarView.svelte";
    import CalendarInteractionForm from "./components/CalendarInteractionForm.svelte";
    import MapView from "./views/MapView.svelte";
    import { configureMapKey } from "../services/geocode";
    import PeopleView from "./views/PeopleView.svelte";
    import GraphView from "./views/GraphView.svelte";
    import OrgsView from "./views/OrgsView.svelte";
    import SettingsView from "./views/SettingsView.svelte";
    import PersonDetail from "./components/PersonDetail.svelte";
    import PersonForm from "./components/PersonForm.svelte";
    import ImportDialog from "./components/ImportDialog.svelte";
    import OrgForm from "./components/OrgForm.svelte";
    import OrgDetail from "./components/OrgDetail.svelte";
    import OrgPicker from "./components/OrgPicker.svelte";
    import MembershipForm from "./components/MembershipForm.svelte";
    import OrgSelectDialog from "./components/OrgSelectDialog.svelte";
    import AnniversaryForm from "./components/AnniversaryForm.svelte";
    import LedgerForm from "./components/LedgerForm.svelte";
    import Modal from "./components/Modal.svelte";

    export let plugin: Plugin;

    let booting = true;
    let bootStatus = "正在读取本地工作区设置…";
    let detectHintTimer = 0;
    let fatal = "";
    let settings: ContactsSettings | null = null;
    let health: WorkspaceHealth | null = null;
    let contacts: Contact[] = [];
    let backlinkCounts: Record<string, number> = {};
    let photoStore: ContactPhotoStore = {};
    let store: InteractionStore = { version: 1, events: [] };
    let anniversaryStore: AnniversaryStore = { version: 1, anniversaries: [] };
    let ledgerStore: LedgerStore = { version: 1, entries: [] };
    let homeGeoStore: HomeGeoStore = EMPTY_HOME_GEO;
    let view: WorkbenchView = "home";
    let query = "";
    let settledQuery = "";
    let queryDebounceTimer = 0;
    let homeQuery = "";
    let graphQuery = "";
    let orgQuery = "";
    let mapQuery = "";

    $: {
        window.clearTimeout(queryDebounceTimer);
        queryDebounceTimer = window.setTimeout(() => { settledQuery = query; }, 120);
    }
    $: searchableView = isSearchableView(view);
    $: topSearchValue = getTopSearchValue(view, { home: homeQuery, people: query, orgs: orgQuery, graph: graphQuery, map: mapQuery });
    $: topSearchPlaceholder = getTopSearchPlaceholder(view);

    function clearPeopleFilters() { query = ""; settledQuery = ""; groupFilter = ""; }
    function clearOrgFilters() { orgQuery = ""; }
    function clearMapFilters() { mapQuery = ""; }

    function setTopSearch(value: string) {
        if (view === "home") homeQuery = value;
        else if (view === "people") query = value;
        else if (view === "orgs") orgQuery = value;
        else if (view === "map") mapQuery = value;
        else if (view === "graph") graphQuery = value;
    }
    let homeSearchOpen = false;
    let recentRange: "week" | "month" | "30d" = "30d";
    let birthdayRange: "week" | "month" | "30d" = "30d";
    let homeBlurTimer = 0;
    let backupTimer = 0;
    let backupBusy = false;
    let backupChecked = false;
    let groupFilter = "";
    let sortMode: "name" | "recent" | "birthday" = "name";
    let sortDirection: "asc" | "desc" = "asc";
    let themeColor: ThemeColor = "blue";
    let mapProvider: MapProvider = "amap";
    let language: UiLanguage = "zh";
    let cardFields: ContactCardFields = { ...DEFAULT_CARD_FIELDS };
    let layout: "cards" | "table" = "cards";
    let selected: Contact | null = null;
    let refreshing = false;
    let refreshQueued = false;

    let formOpen = false;
    let formKey = 0;
    let editing: Contact | null = null;
    let formDraft: ContactDraft = emptyDraft();
    let formDuplicates: KernelDoc[] = [];
    let formBusy = false;
    let formError = "";
    let formDirty = false;
    let orgFormDirty = false;
    let pendingClose: "person" | "org" | "calendar" | null = null;

    let importOpen = false;
    let organizations: Organization[] = [];
    let orgDetail: Organization | null = null;
    let orgFormOpen = false;
    let orgFormKey = 0;
    let orgEditing: Organization | null = null;
    let orgFormBusy = false;
    let orgFormError = "";
    let orgPickerOpen = false;
    let orgBusy = false;
    let memberships: OrgMembership[] = [];
    let membershipFormOpen = false;
    let membershipKey = 0;
    let membershipEditing: OrgMembership | null = null;
    let membershipContact: Contact | null = null;
    let membershipOrg: Organization | null = null;
    let membershipBusy = false;
    let membershipError = "";
    let personOrgPickerOpen = false;

    let calendarInteractionOpen = false;
    let calendarInteractionDate = "";
    let calendarInteractionKey = 0;
    let calendarInteractionBusy = false;
    let calendarInteractionError = "";
    let calendarInteractionDirty = false;
    let calendarInteractionPreselect: string[] = [];
    let calendarInteractionInitialNote = "";
    let calendarInteractionInitialKind: "meeting" | "call" | "voice" | "video" | "message" | "gift" | "other" = "meeting";
    let syncingInteractionDocs = false;

    let anniversaryFormOpen = false;
    let anniversaryKey = 0;
    let anniversaryEditing: Anniversary | null = null;
    let anniversaryContact: Contact | null = null;
    let anniversaryBusy = false;
    let anniversaryError = "";

    let ledgerFormOpen = false;
    let ledgerKey = 0;
    let ledgerEditing: LedgerEntry | null = null;
    let ledgerContact: Contact | null = null;
    let ledgerBusy = false;
    let ledgerError = "";
    let toasts: ToastMessage[] = [];
    let toastSeq = 0;
    const toastTimers = new Set<number>();
    let confirmState: { message: string; title: string; confirmLabel: string; danger: boolean; resolve: (value: boolean) => void } | null = null;

    function askConfirm(message: string, options: { title?: string; confirmLabel?: string; danger?: boolean } = {}): Promise<boolean> {
        return new Promise((resolve) => {
            confirmState = {
                message,
                title: options.title ?? "确认操作",
                confirmLabel: options.confirmLabel ?? "确认",
                danger: options.danger ?? true,
                resolve,
            };
        });
    }

    function answerConfirm(ok: boolean) {
        const state = confirmState;
        confirmState = null;
        state?.resolve(ok);
    }
    let reloadTimer = 0;
    let conflictRefreshTimer = 0;

    $: groups = [...new Set(contacts.map((contact) => contact.group).filter(Boolean))].sort((a, b) => a.localeCompare(b, "zh-Hans-CN"));
    $: homeResults = homeQuery.trim() ? contacts.filter((contact) => contactMatches(contact, homeQuery)).slice(0, 6) : [];
    $: sortedContacts = sortContacts(contacts, sortMode, sortDirection);
    $: filteredContacts = sortedContacts.filter((contact) => contactMatches(contact, settledQuery) && (!groupFilter || contact.group === groupFilter));
    $: birthdayCutoffDays = (() => {
        const now = new Date();
        if (birthdayRange === "week") {
            return 6 - ((now.getDay() + 6) % 7);
        }
        if (birthdayRange === "30d") return 29;
        return new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate();
    })();
    $: birthdays = upcomingBirthdays(contacts, 370).filter((item) => item.days <= birthdayCutoffDays);
    $: stale = settings ? staleContacts(contacts, store, settings.staleDays) : [];
    $: recentContactList = recentContacts(contacts, store, recentRange);
    $: recentCount = recentContactList.length;
    $: anniversaryInfo = upcomingAnniversaries(anniversaryStore, contacts, 60);
    $: selectedAnniversaries = selected
        ? anniversariesForPerson(anniversaryStore, selected.docId)
            .map((anniversary) => {
                const next = nextAnniversary(anniversary);
                return next ? { anniversary, contact: selected as Contact, ...next } : null;
            })
            .filter((item): item is AnniversaryInfo => item !== null)
            .sort((a, b) => a.days - b.days || a.anniversary.title.localeCompare(b.anniversary.title, "zh-Hans-CN"))
        : [];
    $: selectedLedger = selected ? ledgerForPerson(ledgerStore, selected.docId) : [];
    $: selectedInteractions = selected ? interactionsOf(store, selected.docId) : [];
    $: interactionParticipants = (() => {
        const result: Record<string, Contact[]> = {};
        if (!selected) return result;
        for (const event of selectedInteractions) {
            if (!event.groupId) continue;
            const seen = new Set<string>();
            const others: Contact[] = [];
            for (const other of store.events) {
                if (other.groupId !== event.groupId || other.docId === selected.docId) continue;
                const contact = contacts.find((item) => item.docId === other.docId);
                if (contact && !seen.has(contact.docId)) {
                    seen.add(contact.docId);
                    others.push(contact);
                }
            }
            if (others.length) result[event.id] = others;
        }
        return result;
    })();
    $: selectedMemberships = selected ? memberships.filter((membership) => membership.personDocId === selected?.docId) : [];
    $: contactByDocId = new Map(contacts.map((contact) => [contact.docId, contact]));
    $: orgRows = orgDetail
        ? memberships
            .filter((membership) => membership.orgId === orgDetail?.id)
            .map((membership) => ({ membership, contact: contactByDocId.get(membership.personDocId) }))
            .filter((row): row is { membership: OrgMembership; contact: Contact } => Boolean(row.contact))
            .sort((a, b) => (isActiveStatus(a.membership.status) === isActiveStatus(b.membership.status) ? a.contact.name.localeCompare(b.contact.name, "zh-Hans-CN") : isActiveStatus(a.membership.status) ? -1 : 1))
        : [];
    $: activeOrgContactIds = orgDetail
        ? new Set(memberships.filter((membership) => membership.orgId === orgDetail?.id && isActiveStatus(membership.status)).map((membership) => membership.personDocId))
        : new Set<string>();
    $: orgCandidates = orgDetail ? contacts.filter((contact) => !activeOrgContactIds.has(contact.docId)) : [];

    onMount(() => {
        void boot();
        window.addEventListener("renmai:data-changed", onExternalChange);
    });

    onDestroy(() => {
        window.removeEventListener("renmai:data-changed", onExternalChange);
        window.clearTimeout(reloadTimer);
        window.clearTimeout(homeBlurTimer);
        window.clearTimeout(detectHintTimer);
        window.clearTimeout(backupTimer);
        window.clearTimeout(conflictRefreshTimer);
        window.clearTimeout(queryDebounceTimer);
        for (const timer of toastTimers) window.clearTimeout(timer);
        toastTimers.clear();
    });

    function setBootStatus(message: string) {
        bootStatus = message;
        recordDiagnostic("boot", message);
    }

    function scheduleDetectionHint(message: string) {
        window.clearTimeout(detectHintTimer);
        detectHintTimer = window.setTimeout(() => {
            if (booting) setBootStatus(message);
        }, 500);
    }

    async function boot() {
        await restoreDiagnostics(plugin);
        recordDiagnostic("boot:start");
        try {
            const prepareAt = performance.now();
            await migrateLegacyData(plugin);
            const afterMigrate = performance.now();
            const [prefs, loaded] = await Promise.all([loadUiPreferences(plugin), loadSettings(plugin)]);
            recordDiagnostic("boot:timing", `prepare:${Math.round(afterMigrate - prepareAt)}ms settings:${Math.round(performance.now() - afterMigrate)}ms`);
            layout = prefs.view;
            sortMode = prefs.sort;
            sortDirection = prefs.direction;
            themeColor = prefs.theme;
            mapProvider = prefs.mapProvider;
            language = prefs.language;
            cardFields = prefs.cardFields;
            if (!loaded) {
                booting = false;
                return;
            }
            settings = loaded;
            configureMapKey(loaded.amapKey);
            // 正常打开时静默检查；超过 500ms 才显示检查状态，避免每次打开都像在恢复数据。
            let initialHealth: WorkspaceHealth;
            try {
                const result = await ensureWorkspace(plugin, loaded, setBootStatus, (message) => {
                    if (message) scheduleDetectionHint(message);
                    else window.clearTimeout(detectHintTimer);
                });
                settings = result.settings;
                initialHealth = result.health;
            } catch (error) {
                settings = null;
                setBootStatus("自动恢复失败，正在回到初始化向导…");
                booting = false;
                notify(error instanceof Error ? `自动恢复失败：${error.message}` : "自动恢复失败，请重新初始化工作区", "error");
                return;
            }
            health = initialHealth;
            setBootStatus("正在载入联系人数据…");
            await refresh();
        } catch (error) {
            fatal = error instanceof Error ? error.message : String(error);
            recordDiagnostic("boot:error", fatal);
            settings = null;
        } finally {
            window.clearTimeout(detectHintTimer);
            booting = false;
            void persistDiagnostics(plugin);
        }
    }

    function onExternalChange() {
        if (!settings) return;
        window.clearTimeout(reloadTimer);
        window.clearTimeout(homeBlurTimer);
        reloadTimer = window.setTimeout(() => { void refresh(); }, 250);
    }

    async function refresh() {
        if (!settings) return;
        if (refreshing) {
            refreshQueued = true;
            return;
        }
        refreshing = true;
        try {
            do {
                refreshQueued = false;
                await refreshOnce();
            } while (refreshQueued && settings);
        } finally {
            refreshing = false;
        }
    }

    async function refreshOnce() {
        const refreshStartedAt = performance.now();
        try {
        // 联系人查询与独立 JSON 存储并行加载，减少启动/刷新时的串行等待。
        const timed = <T>(label: string, task: Promise<T>): Promise<T> => {
            const startedAt = performance.now();
            return task.then((value) => {
                recordDiagnostic("refresh:step", `${label}:${Math.round(performance.now() - startedAt)}ms`);
                return value;
            });
        };
        const [people, interactionStore, anniversaryData, ledgerData, geoData, photos, preloadedOrgs, preloadedMemberships] = await Promise.all([
            timed("contacts", loadContacts(settings)),
            timed("interactions", loadInteractions(plugin)),
            timed("anniversaries", loadAnniversaryStore(plugin)),
            timed("ledger", loadLedgerStore(plugin)),
            timed("homeGeo", loadHomeGeo(plugin)),
            timed("photos", loadContactPhotos(plugin)),
            timed("organizations", loadOrganizationStore(plugin)),
            timed("memberships", loadMembershipStore(plugin)),
        ]);
        const loadsDoneAt = performance.now();
        photoStore = photos;
        // 组织与经历存储也已在上面并行读完；没有定义/迁移变更时只需内存计算。
        const orgList = await syncOrganizations(plugin, people, preloadedOrgs);
        const membershipStore = await syncLegacyMemberships(plugin, people, orgList, preloadedMemberships);
        recordDiagnostic("refresh:timing", `load:${Math.round(loadsDoneAt - refreshStartedAt)}ms org:${Math.round(performance.now() - loadsDoneAt)}ms total:${Math.round(performance.now() - refreshStartedAt)}ms`);
        contacts = withHomeGeo(people, geoData).map((contact) => ({ ...contact, photo: photos[contact.docId] ?? "" }));
        homeGeoStore = geoData;
        void loadBacklinkCounts(contacts.map((contact) => contact.docId))
            .then((counts) => { backlinkCounts = counts; })
            .catch((error) => console.warn("[mankeep] load backlinks failed", error));
        store = interactionStore;
        anniversaryStore = anniversaryData;
        ledgerStore = ledgerData;
        organizations = orgList;
        // Logo 独立加载，不阻塞首屏；档案和经历已可先显示。
        void loadOrganizationLogos(plugin).then((logos) => {
            organizations = organizations.map((org) => ({ ...org, logo: logos[org.id] ?? org.logo }));
        });
        memberships = membershipStore.memberships;
        if (selected) {
            const current = selected;
            selected = contacts.find((contact) => contact.itemId === current.itemId) ?? null;
        }
        if (orgDetail) {
            const currentOrg = orgDetail;
            orgDetail = orgList.find((org) => org.id === currentOrg.id) ?? null;
        }
        if (!backupChecked) {
            backupChecked = true;
            await ensureBackupNow();
        }        } catch (error) {
            notify(error instanceof Error ? error.message : String(error), "error");
        }
    }

    async function syncAllInteractionDocsNow() {
        if (!settings || syncingInteractionDocs) return;
        syncingInteractionDocs = true;
        try {
            const count = await syncAllInteractionDocs(plugin, store.events);
            notify(count ? `已把 ${count} 位联系人的互动记录同步到个人文档` : "没有可同步的互动记录", "success");
        } finally {
            syncingInteractionDocs = false;
        }
    }

    function backupPayload(): BackupPayload | null {
        if (!settings) return null;
        return buildBackupPayload({
            settings,
            interactions: store,
            organizations,
            memberships,
            anniversaries: anniversaryStore,
            ledger: ledgerStore,
            homeGeo: homeGeoStore,
        });
    }

    async function ensureBackupNow() {
        const payload = backupPayload();
        if (!payload) return;
        try {
            await ensureBackup(settings!, payload);
        } catch {
            /* 首次镜像失败不阻断使用；手动备份仍可用 */
        }
    }

    function scheduleBackup() {
        if (!settings) return;
        window.clearTimeout(backupTimer);
        backupTimer = window.setTimeout(() => { void writeBackupNow(false); }, 900);
    }

    async function writeBackupNow(showToast: boolean) {
        if (!settings || backupBusy) return;
        // 自动备份在私有数据为空时跳过，避免插件数据被卸载/清空后把好备份覆盖成空。
        if (!showToast && !organizations.length && !memberships.length && !store.events.length) return;
        backupBusy = true;
        try {
            const payload = backupPayload();
            if (!payload) return;
            await writeBackup(settings, payload);
            if (showToast) notify("已备份到「人脉数据备份」文档", "success");
        } catch (error) {
            if (showToast) notify(error instanceof Error ? error.message : String(error), "error");
        } finally {
            backupBusy = false;
        }
    }

    async function rollbackRestoredBackup(snapshot: BackupPayload) {
        forgetStoreRevision(snapshot.settings);
        await saveSettings(plugin, snapshot.settings);
        configureMapKey(snapshot.settings.amapKey);
        forgetStoreRevision(snapshot.homeGeo);
        await saveHomeGeo(plugin, snapshot.homeGeo);
        homeGeoStore = snapshot.homeGeo;
        forgetStoreRevision(snapshot.interactions);
        await saveInteractions(plugin, snapshot.interactions);
        forgetStoreRevision(snapshot.organizations);
        await saveOrganizationStore(plugin, snapshot.organizations);
        forgetStoreRevision(snapshot.memberships);
        await saveMembershipStore(plugin, snapshot.memberships);
        forgetStoreRevision(snapshot.anniversaries);
        await saveAnniversaryStore(plugin, snapshot.anniversaries);
        forgetStoreRevision(snapshot.ledger);
        await saveLedgerStore(plugin, snapshot.ledger);
        settings = snapshot.settings;
        await reconcilePrimaryOrgs(plugin, snapshot.settings, contacts, snapshot.memberships.memberships, snapshot.organizations.organizations, { clearUnlinked: true });
        await refresh();
    }

    async function restoreFromBackup() {
        if (!settings || backupBusy) return;
        backupBusy = true;
        const safety = backupPayload();
        try {
            const payload = await readBackup(settings);
            if (!payload) throw new Error("没有找到「人脉数据备份」文档，或文档内容已损坏");
            const names = Object.fromEntries(contacts.map((contact) => [contact.docId, contact.name]));
            const details = backupDiffDetails(backupPayload(), payload, names);
            const detailText = details.length ? `\n字段变化：\n${details.slice(0, 10).join("\n")}${details.length > 10 ? `\n…另有 ${details.length - 10} 项` : ""}` : "";
            if (!await askConfirm(`将恢复备份：${backupSummary(payload)}。\n与当前数据对比：${backupDiffSummary(backupPayload(), payload)}\n+ 新增 / ~ 变更 / - 删除。${detailText}\n当前这些数据会被覆盖，是否继续？`)) return;
            if (payload.settings) {
                const next: ContactsSettings = mergeRestoredSettings(settings, payload.settings);
                await saveSettings(plugin, next);
                settings = next;
                configureMapKey(next.amapKey);
            }
            await saveHomeGeo(plugin, payload.homeGeo ?? EMPTY_HOME_GEO);
            homeGeoStore = payload.homeGeo ?? EMPTY_HOME_GEO;
            await saveInteractions(plugin, payload.interactions);
            await saveOrganizationStore(plugin, payload.organizations);
            await saveMembershipStore(plugin, payload.memberships);
            await saveAnniversaryStore(plugin, payload.anniversaries);
            await saveLedgerStore(plugin, payload.ledger);
            await reconcilePrimaryOrgs(plugin, settings, contacts, payload.memberships.memberships, payload.organizations.organizations, { clearUnlinked: true });
            await refresh();
            await syncAllInteractionDocs(plugin, payload.interactions.events);
            scheduleBackup();
            notify("已从「人脉数据备份」恢复", "success");
        } catch (error) {
            const message = error instanceof Error ? error.message : String(error);
            if (safety) {
                try {
                    await rollbackRestoredBackup(safety);
                    notify(`恢复失败，已还原恢复前的数据：${message}`, "error");
                } catch (rollbackError) {
                    notify(`恢复失败且自动回滚失败：${message} / ${rollbackError instanceof Error ? rollbackError.message : String(rollbackError)}`, "error");
                }
            } else {
                notify(message, "error");
            }
        } finally {
            backupBusy = false;
        }
    }

    function notify(text: string, kind: ToastKind = "info") {
        if (kind === "error") recordDiagnostic("error", text);
        if (kind === "error" && isStorageConflict(text)) {
            window.clearTimeout(conflictRefreshTimer);
            conflictRefreshTimer = window.setTimeout(() => {
                void refresh().then(() => notify("已刷新其他窗口的最新数据，请重试刚才的操作", "info"));
            }, 0);
        }
        const id = ++toastSeq;
        toasts = [...toasts, { id, kind, text }];
        const timer = window.setTimeout(() => {
            toastTimers.delete(timer);
            toasts = toasts.filter((toast) => toast.id !== id);
        }, 4200);
        toastTimers.add(timer);
    }

    function navigate(next: WorkbenchView) {
        view = next;
    }

    function openPerson(contact: Contact) {
        const startedAt = performance.now();
        selected = contact;
        void tick().then(() => recordDiagnostic("ui:timing", `openPerson:${Math.round(performance.now() - startedAt)}ms`));
        void syncInteractionDoc(plugin, contact.docId, store.events);
    }

    function submitHomeSearch() {
        if (!homeQuery.trim()) return;
        query = homeQuery.trim();
        homeQuery = "";
        homeSearchOpen = false;
        navigate("people");
    }

    function openHomeResult(contact: Contact) {
        homeQuery = "";
        homeSearchOpen = false;
        selected = contact;
        void syncInteractionDoc(plugin, contact.docId, store.events);
    }

    function startCreate() {
        editing = null;
        formDirty = false;
        formDraft = emptyDraft();
        formDuplicates = [];
        formError = "";
        formKey += 1;
        formOpen = true;
    }

    function startEdit(contact: Contact) {
        const startedAt = performance.now();
        editing = contact;
        formDirty = false;
        formDraft = contactToDraft(contact);
        formDuplicates = [];
        formError = "";
        formKey += 1;
        formOpen = true;
        void tick().then(() => recordDiagnostic("ui:timing", `startEdit:${Math.round(performance.now() - startedAt)}ms`));
    }

    function openOrg(org: Organization) {
        const startedAt = performance.now();
        orgDetail = org;
        void tick().then(() => recordDiagnostic("ui:timing", `openOrg:${Math.round(performance.now() - startedAt)}ms`));
    }

    async function setSelf(contact: Contact | null) {
        if (!settings) return;
        try {
            const next: ContactsSettings = { ...settings, selfDocId: contact?.docId ?? "" };
            await saveSettings(plugin, next);
            settings = next;
            notify(contact ? `已把「${contact.name}」设为本人` : "已取消本人标记", "success");
        } catch (error) {
            notify(error instanceof Error ? error.message : String(error), "error");
        }
    }

    function startCreateOrg() {
        orgEditing = null;
        orgFormDirty = false;
        orgFormError = "";
        orgFormKey += 1;
        orgFormOpen = true;
    }

    function startEditOrg(org: Organization) {
        const startedAt = performance.now();
        orgEditing = org;
        orgFormDirty = false;
        orgFormError = "";
        orgFormKey += 1;
        orgFormOpen = true;
        void tick().then(() => recordDiagnostic("ui:timing", `startEditOrg:${Math.round(performance.now() - startedAt)}ms`));
    }

    function requestClosePersonForm() {
        if (formBusy) return;
        if (!formDirty) {
            formOpen = false;
            return;
        }
        pendingClose = "person";
    }

    function requestCloseOrgForm() {
        if (orgFormBusy) return;
        if (!orgFormDirty) {
            orgFormOpen = false;
            return;
        }
        pendingClose = "org";
    }

    function discardPendingClose() {
        if (pendingClose === "person") {
            formOpen = false;
            formDirty = false;
        } else if (pendingClose === "org") {
            orgFormOpen = false;
            orgFormDirty = false;
        } else if (pendingClose === "calendar") {
            calendarInteractionOpen = false;
            calendarInteractionDirty = false;
        }
        pendingClose = null;
    }

    function savePendingClose() {
        const type = pendingClose;
        pendingClose = null;
        if (type === "person") document.getElementById("rm-person-form")?.requestSubmit();
        if (type === "org") document.getElementById("rm-org-form")?.requestSubmit();
        if (type === "calendar") document.getElementById("rm-calendar-interaction-form")?.requestSubmit();
    }

    async function saveOrg(patch: OrganizationInput) {
        if (!settings || orgFormBusy) return;
        orgFormBusy = true;
        orgFormError = "";
        try {
            if (orgEditing) {
                const oldName = orgEditing.name;
                const updated = await updateOrganizationMeta(plugin, orgEditing.id, patch);
                if (patch.departmentRenames && Object.keys(patch.departmentRenames).length) {
                    await renameMembershipDepartments(plugin, orgEditing.id, patch.departmentRenames);
                }
                if (oldName !== updated.name) {
                    const nextOrgs = organizations.map((org) => org.id === updated.id ? updated : org);
                    const memberStore = await loadMembershipStore(plugin);
                    await reconcilePrimaryOrgs(plugin, settings, contacts, memberStore.memberships, nextOrgs, { clearUnlinked: true });
                }
                orgFormOpen = false;
                await refresh();
                scheduleBackup();
                orgDetail = organizations.find((org) => org.id === updated.id) ?? null;
                notify("组织已更新", "success");
            } else {
                const created = await createOrganization(plugin, patch);
                orgFormOpen = false;
                await refresh();
                scheduleBackup();
                orgDetail = organizations.find((org) => org.id === created.id) ?? null;
                notify("组织已创建", "success");
            }
        } catch (error) {
            orgFormError = error instanceof Error ? error.message : String(error);
        } finally {
            orgFormBusy = false;
        }
    }

    async function deleteOrg(org: Organization) {
        if (!settings || orgBusy) return;
        if (!await askConfirm(`确定删除组织「${org.name}」？成员的组织经历会一起删除，人物文档和联系人不会删除。`)) return;
        orgBusy = true;
        try {
            await removeMembershipsForOrg(plugin, org.id);
            const memberStore = await loadMembershipStore(plugin);
            const remainingOrgs = organizations.filter((item) => item.id !== org.id);
            await reconcilePrimaryOrgs(plugin, settings, contacts, memberStore.memberships, remainingOrgs, { clearUnlinked: true });
            await removeOrganization(plugin, org.id);
            orgDetail = null;
            await refresh();
            scheduleBackup();
            notify("组织已删除", "success");
        } catch (error) {
            notify(error instanceof Error ? error.message : String(error), "error");
        } finally {
            orgBusy = false;
        }
    }

    async function addOrgMembers(docIds: string[]) {
        if (!settings || !orgDetail || orgBusy) return;
        orgBusy = true;
        try {
            await addMemberships(plugin, docIds.map((docId) => ({
                orgId: orgDetail!.id,
                personDocId: docId,
                startDate: "",
                status: "current",
            })));
            const memberStore = await loadMembershipStore(plugin);
            await reconcilePrimaryOrgs(plugin, settings, contacts, memberStore.memberships, organizations, { clearUnlinked: true });
            orgPickerOpen = false;
            await refresh();
            scheduleBackup();
            notify(`已添加 ${docIds.length} 位成员`, "success");
        } catch (error) {
            notify(error instanceof Error ? error.message : String(error), "error");
        } finally {
            orgBusy = false;
        }
    }

    async function removeOrgMember(membership: OrgMembership) {
        if (!settings || !orgDetail || orgBusy) return;
        const contact = contacts.find((item) => item.docId === membership.personDocId);
        if (!contact) return;
        if (!await askConfirm(`把「${contact.name}」的这段组织经历移出「${orgDetail.name}」？`)) return;
        orgBusy = true;
        try {
            await removeMembership(plugin, membership.id);
            const memberStore = await loadMembershipStore(plugin);
            await reconcilePrimaryOrgs(plugin, settings, contacts, memberStore.memberships, organizations, { clearUnlinked: true });
            await refresh();
            scheduleBackup();
            notify("已移出组织", "success");
        } catch (error) {
            notify(error instanceof Error ? error.message : String(error), "error");
        } finally {
            orgBusy = false;
        }
    }

    function openMembershipForm(membership: OrgMembership) {
        const contact = contacts.find((item) => item.docId === membership.personDocId);
        const org = organizations.find((item) => item.id === membership.orgId);
        if (!contact || !org) return;
        membershipEditing = membership;
        membershipContact = contact;
        membershipOrg = org;
        membershipError = "";
        membershipKey += 1;
        membershipFormOpen = true;
    }

    function startAddExperience(contact: Contact) {
        membershipContact = contact;
        membershipEditing = null;
        membershipOrg = null;
        membershipError = "";
        personOrgPickerOpen = true;
    }

    function chooseExperienceOrg(org: Organization) {
        personOrgPickerOpen = false;
        membershipOrg = org;
        membershipEditing = null;
        membershipError = "";
        membershipKey += 1;
        membershipFormOpen = true;
    }

    async function saveMembership(patch: { role: string; position: string; startDate: string; endDate: string; status: OrgMembershipStatus }) {
        if (!settings || !membershipOrg || !membershipContact || membershipBusy) return;
        membershipBusy = true;
        membershipError = "";
        try {
            if (membershipEditing) {
                await updateMembership(plugin, membershipEditing.id, patch);
            } else {
                await addMemberships(plugin, [{
                    orgId: membershipOrg.id,
                    personDocId: membershipContact.docId,
                    role: patch.role,
                    position: patch.position,
                    startDate: patch.startDate,
                    endDate: patch.endDate,
                    status: patch.status,
                }]);
            }
            const memberStore = await loadMembershipStore(plugin);
            await reconcilePrimaryOrgs(plugin, settings, contacts, memberStore.memberships, organizations, { clearUnlinked: true });
            membershipFormOpen = false;
            await refresh();
            scheduleBackup();
            notify(membershipEditing ? "组织经历已保存" : "已添加组织经历", "success");
        } catch (error) {
            membershipError = error instanceof Error ? error.message : String(error);
        } finally {
            membershipBusy = false;
        }
    }

    function startAddAnniversary(contact: Contact) {
        anniversaryContact = contact;
        anniversaryEditing = null;
        anniversaryError = "";
        anniversaryKey += 1;
        anniversaryFormOpen = true;
    }

    function startEditAnniversary(item: AnniversaryInfo) {
        anniversaryContact = item.contact;
        anniversaryEditing = item.anniversary;
        anniversaryError = "";
        anniversaryKey += 1;
        anniversaryFormOpen = true;
    }

    async function saveAnniversary(patch: { title: string; date: string; note: string }) {
        if (!settings || !anniversaryContact || anniversaryBusy) return;
        anniversaryBusy = true;
        anniversaryError = "";
        try {
            if (anniversaryEditing) await updateAnniversary(plugin, anniversaryEditing.id, patch);
            else await addAnniversary(plugin, { personDocId: anniversaryContact.docId, ...patch });
            anniversaryFormOpen = false;
            await refresh();
            scheduleBackup();
            notify(anniversaryEditing ? "纪念日已更新" : "已添加纪念日", "success");
        } catch (error) {
            anniversaryError = error instanceof Error ? error.message : String(error);
        } finally {
            anniversaryBusy = false;
        }
    }

    async function deleteAnniversary(item: AnniversaryInfo) {
        if (!await askConfirm(`删除「${item.anniversary.title}」这个纪念日？`)) return;
        try {
            await removeAnniversary(plugin, item.anniversary.id);
            await refresh();
            scheduleBackup();
            notify("纪念日已删除", "success");
        } catch (error) {
            notify(error instanceof Error ? error.message : String(error), "error");
        }
    }

    function startAddLedger(contact: Contact) {
        ledgerContact = contact;
        ledgerEditing = null;
        ledgerError = "";
        ledgerKey += 1;
        ledgerFormOpen = true;
    }

    function startEditLedger(entry: LedgerEntry) {
        ledgerContact = selected;
        ledgerEditing = entry;
        ledgerError = "";
        ledgerKey += 1;
        ledgerFormOpen = true;
    }

    async function saveLedger(patch: {
        category: LedgerCategory;
        direction: LedgerDirection;
        content: string;
        amount: number;
        occurredAt: string;
        dueAt: string;
        settled: boolean;
    }) {
        if (!settings || !ledgerContact || ledgerBusy) return;
        ledgerBusy = true;
        ledgerError = "";
        try {
            const input = { personDocId: ledgerContact.docId, ...patch };
            if (ledgerEditing) await updateLedgerEntry(plugin, ledgerEditing.id, input);
            else await addLedgerEntry(plugin, input);
            ledgerFormOpen = false;
            await refresh();
            scheduleBackup();
            notify(ledgerEditing ? "账单已更新" : "已记录往来账单", "success");
        } catch (error) {
            ledgerError = error instanceof Error ? error.message : String(error);
        } finally {
            ledgerBusy = false;
        }
    }

    async function deleteLedger(entry: LedgerEntry) {
        const who = contacts.find((contact) => contact.docId === entry.personDocId)?.name ?? "该联系人";
        const what = entry.content.trim() || "未命名账单";
        if (!await askConfirm(`删除「${who}」的往来账单「${what}」？`)) return;
        try {
            await removeLedgerEntry(plugin, entry.id);
            await refresh();
            scheduleBackup();
            notify("账单已删除", "success");
        } catch (error) {
            notify(error instanceof Error ? error.message : String(error), "error");
        }
    }

    async function toggleLedger(entry: LedgerEntry) {
        try {
            await setLedgerSettled(plugin, entry.id, !entry.settled);
            await refresh();
            scheduleBackup();
            notify(entry.settled ? "已恢复为待结清" : "已标记结清", "success");
        } catch (error) {
            notify(error instanceof Error ? error.message : String(error), "error");
        }
    }

    async function checkName(name: string) {
        if (!settings || !name.trim()) {
            formDuplicates = [];
            return;
        }
        try {
            const docs = await previewName(settings, name);
            formDuplicates = docs.filter((doc) => doc.id !== editing?.docId);
        } catch {
            formDuplicates = [];
        }
    }

    async function resolveHomeGeo(docIds: string[], point: { lng: number; lat: number }, address: string) {
        const entries = { ...homeGeoStore.entries };
        for (const docId of docIds) entries[docId] = { lng: point.lng, lat: point.lat, address };
        const next: HomeGeoStore = { version: 1, entries };
        await saveHomeGeo(plugin, next);
        homeGeoStore = next;
        await refresh();
    }

    async function resolveWorkGeo(orgId: string, point: { lng: number; lat: number }, address: string) {
        const organization = organizations.find((org) => org.id === orgId);
        if (!organization) return;
        const patch: OrganizationInput = { ...organization, mapLng: point.lng, mapLat: point.lat, mapAddress: address };
        await updateOrganizationMeta(plugin, orgId, patch);
        await refresh();
    }

    async function saveForm(draft: ContactDraft) {
        if (!settings || formBusy) return;
        formBusy = true;
        formError = "";
        try {
            const saved = editing ? await updateContact(settings, editing, draft) : await createContact(settings, draft);
            const nextPhotos = { ...photoStore };
            if (draft.photo) nextPhotos[saved.docId] = draft.photo;
            else delete nextPhotos[saved.docId];
            await saveContactPhotos(plugin, nextPhotos);
            photoStore = nextPhotos;
            const address = draft.address.trim();
            // 地址改过时保留旧坐标，避免用户只改门牌/备注就丢掉已选好的位置；
            // 只有用户点击「清除坐标」把坐标置空时才删除。
            const hasGeo = typeof draft.homeLng === "number" && Number.isFinite(draft.homeLng)
                && typeof draft.homeLat === "number" && Number.isFinite(draft.homeLat);
            const entries = { ...homeGeoStore.entries };
            if (hasGeo) {
                const geo = {
                    lng: draft.homeLng as number,
                    lat: draft.homeLat as number,
                    address: draft.homeMapAddress || address,
                };
                const target = normalizeHomeAddress(address);
                // 同一家庭住址共用一份坐标，多个联系人不需要重复选点。
                if (address) {
                    for (const contact of contacts) {
                        if (normalizeHomeAddress(contact.address) === target) entries[contact.docId] = geo;
                    }
                }
                entries[saved.docId] = geo;
            } else {
                delete entries[saved.docId];
            }
            const nextGeo: HomeGeoStore = { version: 1, entries };
            await saveHomeGeo(plugin, nextGeo);
            homeGeoStore = nextGeo;
            formOpen = false;
            await refresh();
            selected = saved;
            notify(editing ? "资料已保存" : "联系人已创建", "success");
        } catch (error) {
            formError = error instanceof Error ? error.message : String(error);
        } finally {
            formBusy = false;
        }
    }

    async function removePerson(contact: Contact, deleteDocument: boolean) {
        if (!settings) return;
        const message = deleteDocument
            ? `确定删除「${contact.name}」并同时删除人物文档？此操作不可恢复。`
            : `确定从人脉移除「${contact.name}」？人物文档会保留。`;
        if (!await askConfirm(message)) return;
        try {
            await deleteContact(settings, contact, deleteDocument);
            await removeMembershipsForPerson(plugin, contact.docId);
            if (photoStore[contact.docId]) {
                const nextPhotos = { ...photoStore };
                delete nextPhotos[contact.docId];
                await saveContactPhotos(plugin, nextPhotos);
                photoStore = nextPhotos;
            }
            if (homeGeoStore.entries[contact.docId]) {
                const entries = { ...homeGeoStore.entries };
                delete entries[contact.docId];
                const nextGeo: HomeGeoStore = { version: 1, entries };
                await saveHomeGeo(plugin, nextGeo);
                homeGeoStore = nextGeo;
            }
            if (settings.selfDocId === contact.docId) {
                const next: ContactsSettings = { ...settings, selfDocId: "" };
                await saveSettings(plugin, next);
                settings = next;
            }
            const remaining: InteractionStore = { version: 1, events: store.events.filter((event) => event.docId !== contact.docId) };
            await saveInteractions(plugin, remaining);
            store = remaining;
            if (selected?.itemId === contact.itemId) selected = null;
            await refresh();
            scheduleBackup();
            notify(deleteDocument ? "联系人和文档已删除" : "已从人脉移除", "success");
        } catch (error) {
            notify(error instanceof Error ? error.message : String(error), "error");
        }
    }

    function openCalendarInteraction(date: string) {
        calendarInteractionDate = date;
        calendarInteractionPreselect = [];
        calendarInteractionInitialNote = "";
        calendarInteractionInitialKind = "meeting";
        calendarInteractionError = "";
        calendarInteractionDirty = false;
        calendarInteractionKey += 1;
        calendarInteractionOpen = true;
    }

    function openBacklinkInteraction(contact: Contact, detail: BacklinkDetail) {
        calendarInteractionDate = todayString();
        calendarInteractionPreselect = [contact.docId];
        calendarInteractionInitialNote = interactionNoteWithoutMentions(detail.sourceText, contact.name) || `来源：${detail.sourceTitle}`;
        calendarInteractionInitialKind = "other";
        calendarInteractionError = "";
        calendarInteractionDirty = false;
        calendarInteractionKey += 1;
        calendarInteractionOpen = true;
    }

    function requestCloseCalendarInteraction() {
        if (calendarInteractionBusy) return;
        if (!calendarInteractionDirty) {
            calendarInteractionOpen = false;
            return;
        }
        pendingClose = "calendar";
    }

    async function saveCalendarInteraction(payload: { date: string; kind: Parameters<typeof addInteraction>[3]; note: string; location: string; docIds: string[] }) {
        if (calendarInteractionBusy) return;
        calendarInteractionBusy = true;
        calendarInteractionError = "";
        try {
            const groupId = payload.docIds.length > 1 ? newInteractionId() : "";
            for (const docId of payload.docIds) {
                await addInteraction(plugin, docId, payload.date, payload.kind, payload.note, payload.location, groupId);
            }
            store = await loadInteractions(plugin);
            for (const docId of payload.docIds) await syncInteractionDoc(plugin, docId, store.events);
            scheduleBackup();
            calendarInteractionOpen = false;
            calendarInteractionDirty = false;
            notify(`已为 ${payload.docIds.length} 位联系人记录互动`, "success");
        } catch (error) {
            calendarInteractionError = error instanceof Error ? error.message : String(error);
        } finally {
            calendarInteractionBusy = false;
        }
    }

    async function recordInteraction(date: string, kind: Parameters<typeof addInteraction>[3], note: string, location: string) {
        if (!selected) return;
        try {
            await addInteraction(plugin, selected.docId, date, kind, note, location);
            store = await loadInteractions(plugin);
            await syncInteractionDoc(plugin, selected.docId, store.events);
            scheduleBackup();
            notify("互动已记录", "success");
        } catch (error) {
            notify(error instanceof Error ? error.message : String(error), "error");
        }
    }

    async function editInteraction(id: string, date: string, kind: Parameters<typeof addInteraction>[3], note: string, location: string) {
        try {
            const event = store.events.find((item) => item.id === id);
            await updateInteraction(plugin, id, date, kind, note, location);
            store = await loadInteractions(plugin);
            if (event) await syncInteractionDoc(plugin, event.docId, store.events);
            scheduleBackup();
            notify("互动已更新", "success");
        } catch (error) {
            notify(error instanceof Error ? error.message : String(error), "error");
        }
    }

    async function deleteCalendarInteractions(ids: string[]) {
        if (!ids.length) return;
        const events = store.events.filter((event) => ids.includes(event.id));
        const message = ids.length > 1
            ? `删除这组共 ${ids.length} 条互动记录？`
            : `删除「${contacts.find((contact) => contact.docId === events[0]?.docId)?.name ?? "该联系人"}」在 ${events[0]?.date ?? "未知日期"} 的互动记录？`;
        if (!await askConfirm(message)) return;
        try {
            const docIds = [...new Set(store.events.filter((event) => ids.includes(event.id)).map((event) => event.docId))];
            for (const id of ids) await removeInteraction(plugin, id);
            store = await loadInteractions(plugin);
            for (const docId of docIds) await syncInteractionDoc(plugin, docId, store.events);
            scheduleBackup();
            notify(ids.length > 1 ? "这组互动记录已删除" : "互动记录已删除", "success");
        } catch (error) {
            notify(error instanceof Error ? error.message : String(error), "error");
        }
    }

    async function deleteInteraction(id: string) {
        const event = store.events.find((item) => item.id === id);
        const who = contacts.find((contact) => contact.docId === event?.docId)?.name ?? "该联系人";
        if (!await askConfirm(`删除「${who}」在 ${event?.date ?? "未知日期"} 的互动记录？`)) return;
        try {
            const event = store.events.find((item) => item.id === id);
            await removeInteraction(plugin, id);
            store = await loadInteractions(plugin);
            if (event) await syncInteractionDoc(plugin, event.docId, store.events);
            scheduleBackup();
        } catch (error) {
            notify(error instanceof Error ? error.message : String(error), "error");
        }
    }

    function openDocById(docId: string) {
        try {
            openTab({ app: plugin.app, doc: { id: docId } });
        } catch (error) {
            notify(error instanceof Error ? error.message : String(error), "error");
        }
    }

    function openDocument(contact: Contact) {
        openDocById(contact.docId);
    }

    function savePreferences() {
        void saveUiPreferences(plugin, { view: layout, sort: sortMode, direction: sortDirection, theme: themeColor, mapProvider, language, cardFields });
    }

    function setLayout(next: "cards" | "table") {
        layout = next;
        savePreferences();
    }

    function setSort(next: "name" | "recent" | "birthday") {
        sortMode = next;
        sortDirection = next === "recent" ? "desc" : "asc";
        savePreferences();
    }

    function setSortDirection(next: "asc" | "desc") {
        sortDirection = next;
        savePreferences();
    }

    function setThemeColor(next: ThemeColor) {
        themeColor = next;
        savePreferences();
    }

    function setMapProvider(next: MapProvider) {
        mapProvider = next;
        savePreferences();
    }

    function setCardFields(next: ContactCardFields) {
        cardFields = next;
        savePreferences();
    }

    function setLanguage(next: UiLanguage) {
        language = next;
        savePreferences();
    }

    $: applyUiLanguage(language);

    async function saveMapDefaultRegion(value: string) {
        if (!settings) return;
        try {
            const next: ContactsSettings = { ...settings, mapDefaultRegion: value.trim() };
            await saveSettings(plugin, next);
            settings = next;
        } catch (error) {
            notify(error instanceof Error ? error.message : String(error), "error");
        }
    }

    async function saveAmapKey(value: string) {
        if (!settings) return;
        try {
            const next: ContactsSettings = { ...settings, amapKey: value.trim() };
            await saveSettings(plugin, next);
            settings = next;
            configureMapKey(next.amapKey);
            notify(next.amapKey ? "已保存高德 Key，地址查找会优先使用高德地理编码" : "已清除高德 Key", "success");
        } catch (error) {
            notify(error instanceof Error ? error.message : String(error), "error");
        }
    }

    async function renameWorkspaceNotebook(name: string): Promise<boolean> {
        if (!settings) return false;
        const nextName = name.trim();
        if (!nextName) {
            notify("笔记本名称不能为空", "error");
            return false;
        }
        if (nextName === settings.notebookName) return true;
        try {
            await renameNotebook(settings.notebookId, nextName);
            const nextSettings = { ...settings, notebookName: nextName };
            await saveSettings(plugin, nextSettings);
            settings = nextSettings;
            notify(`笔记本已重命名为「${nextName}」`, "success");
            return true;
        } catch (error) {
            notify(error instanceof Error ? error.message : String(error), "error");
            return false;
        }
    }

    async function saveReminderSettings(patch: { staleDays: number; birthdayWindowDays: number }) {
        if (!settings) return;
        try {
            const next: ContactsSettings = { ...settings, ...patch };
            await saveSettings(plugin, next);
            settings = next;
            notify("设置已保存", "success");
        } catch (error) {
            notify(error instanceof Error ? error.message : String(error), "error");
        }
    }

    async function repair() {
        if (!settings) return;
        try {
            settings = await repairWorkspace(plugin, settings);
            health = await checkWorkspace(settings);
            await refresh();
            notify(health?.ok ? "体检完成，字段正常" : `体检完成：${health?.message ?? ""}`, health?.ok ? "success" : "info");
        } catch (error) {
            notify(error instanceof Error ? error.message : String(error), "error");
        }
    }

    async function reinitialize() {
        if (!settings) return;
        if (!await askConfirm("重新扫描会按当前笔记本复用已有文档和数据库，不会删除内容。继续？")) return;
        try {
            const current = settings;
            const initialized = await initializeWorkspace(plugin, current.notebookName);
            // 重新扫描只重建锚点/字段，保留用户自己的提醒节奏与本人标记。
            settings = {
                ...initialized,
                selfDocId: current.selfDocId,
                staleDays: current.staleDays,
                birthdayWindowDays: current.birthdayWindowDays,
                amapKey: current.amapKey,
            };
            configureMapKey(settings.amapKey);
            await saveSettings(plugin, settings);
            health = await checkWorkspace(settings);
            await refresh();
            notify("工作区已重新扫描", "success");
        } catch (error) {
            notify(error instanceof Error ? error.message : String(error), "error");
        }
    }

    function exportVCard() {
        if (!downloadVCard(contacts)) notify("还没有联系人可以导出", "info");
    }

    function exportJson() {
        if (!settings) return;
        downloadJsonExport({
            settings,
            contacts,
            organizations,
            memberships,
            interactions: store.events,
            anniversaries: anniversaryStore.anniversaries,
            ledger: ledgerStore.entries,
        });
    }

    async function wizardDone(next: ContactsSettings) {
        settings = next;
        booting = false;
        await refresh();
        health = await checkWorkspace(next);
        notify("Mankeep 工作区已就绪", "success");
    }
</script>

<div class="rm-theme-root" data-theme-color={themeColor}>
{#if !booting && settings && refreshing}
    <div class="rm-refresh-progress" role="status" aria-live="polite" aria-label="正在刷新"><span></span></div>
{/if}
{#if booting}
    <div class="rm-empty" style="height:100%;border:0;border-radius:0">
        <div class="rm-empty-mark"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg></div>
        <strong>正在打开 Mankeep…</strong>
        <p class="rm-boot-status" role="status" aria-live="polite">{bootStatus}</p>
        <p class="rm-boot-note">首次打开、重装或删除旧笔记本后，会先查找旧宿主文档；不会自动删除已有文档。</p>
    </div>
{:else if !settings}
    <Wizard {plugin} onDone={wizardDone} />
{:else}
    <div class="rm-shell">
        <aside class="rm-sidebar">
            <div class="rm-brand">
                <div class="rm-brand-mark"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg></div>
                <div>
                    <div class="rm-brand-name">Mankeep</div>
                    <div class="rm-brand-sub">人脉管理</div>
                </div>
            </div>
            <nav class="rm-nav" aria-label="主导航">
                <button class="rm-nav-item {view === 'home' ? 'active' : ''}" type="button" on:click={() => navigate("home")}>
                    <span class="rm-nav-icon"><Home size={18} strokeWidth={1.8} /></span>
                    首页
                </button>
                <button class="rm-nav-item {view === 'calendar' ? 'active' : ''}" type="button" on:click={() => navigate("calendar")}>
                    <span class="rm-nav-icon"><CalendarDays size={18} strokeWidth={1.8} /></span>
                    日历
                </button>
                <button class="rm-nav-item {view === 'people' ? 'active' : ''}" type="button" on:click={() => navigate("people")}>
                    <span class="rm-nav-icon"><Users size={18} strokeWidth={1.8} /></span>
                    联系人
                </button>
                <button class="rm-nav-item {view === 'orgs' ? 'active' : ''}" type="button" on:click={() => navigate("orgs")}>
                    <span class="rm-nav-icon"><Building2 size={18} strokeWidth={1.8} /></span>
                    组织
                </button>
                <button class="rm-nav-item {view === 'graph' ? 'active' : ''}" type="button" on:click={() => navigate("graph")}>
                    <span class="rm-nav-icon"><Network size={18} strokeWidth={1.8} /></span>
                    图谱
                </button>
                <button class="rm-nav-item {view === 'map' ? 'active' : ''}" type="button" on:click={() => navigate("map")}>
                    <span class="rm-nav-icon"><MapIcon size={18} strokeWidth={1.8} /></span>
                    地图
                </button>
                <button class="rm-nav-item {view === 'settings' ? 'active' : ''}" type="button" on:click={() => navigate("settings")}>
                    <span class="rm-nav-icon"><Settings size={18} strokeWidth={1.8} /></span>
                    设置
                </button>
            </nav>
            <div class="rm-sidebar-footer">
                <span>v1.1.13 · 本地优先</span>
                <span>{contacts.length} 位联系人</span>
            </div>
        </aside>

        <main class="rm-main">
            <header class="rm-topbar">
                <div class="rm-topbar-inner">
                <h1 class="rm-page-title">{VIEW_TITLES[view]}</h1>
                {#if searchableView}
                    <div class="rm-topbar-search">
                        <div class="rm-search">
                            <span class="rm-search-icon"><Search size={15} strokeWidth={1.8} /></span>
                            <input
                                class="rm-input"
                                value={topSearchValue}
                                placeholder={topSearchPlaceholder}
                                aria-label={topSearchPlaceholder}
                                on:input={(event) => setTopSearch(event.currentTarget.value)}
                                on:focus={() => { if (view === "home") homeSearchOpen = true; }}
                                on:blur={() => { if (view === "home") homeBlurTimer = window.setTimeout(() => (homeSearchOpen = false), 160); }}
                                on:keydown={(event) => { if (event.key === "Enter" && view === "home") submitHomeSearch(); if (event.key === "Escape") { setTopSearch(""); homeSearchOpen = false; } }}
                            />
                            {#if topSearchValue}
                                <button class="rm-search-clear" type="button" aria-label="清空搜索" title="清空搜索" on:click={() => { setTopSearch(""); homeSearchOpen = false; }}>
                                    <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>
                                </button>
                            {/if}
                        </div>
                        {#if view === "home" && homeSearchOpen && homeQuery.trim()}
                            <div class="rm-search-pop">
                                {#if homeResults.length}
                                    {#each homeResults as person (person.itemId)}
                                        <button class="rm-search-result" type="button" on:mousedown|preventDefault={() => openHomeResult(person)}>
                                            <span class="rm-search-result-name">{person.name}</span>
                                            <span class="rm-search-result-sub">{[person.org, person.phone, person.group].filter(Boolean).join(" · ") || "未填写联系方式"}</span>
                                        </button>
                                    {/each}
                                    <button class="rm-search-all" type="button" on:mousedown|preventDefault={submitHomeSearch}>
                                        查看全部结果 →
                                    </button>
                                {:else}
                                    <div class="rm-search-empty">没有匹配的联系人</div>
                                {/if}
                            </div>
                        {/if}
                    </div>
                {/if}
                <div class="rm-topbar-spacer"></div>
                {#if view === "orgs"}
                    <button class="rm-btn rm-btn-primary" type="button" on:click={startCreateOrg}>
                        <Plus size={15} strokeWidth={2} />
                        新建组织
                    </button>
                {:else}
                    <button class="rm-btn rm-btn-primary" type="button" on:click={startCreate}>
                        <Plus size={15} strokeWidth={2} />
                        新建联系人
                    </button>
                {/if}
                </div>
            </header>

            <div class="rm-content">
                {#if fatal}<div class="rm-error">{fatal}</div>{/if}
                {#if health && !health.ok && view !== "settings"}
                    <div class="rm-warning" style="display:flex;align-items:center;gap:10px">
                        <span style="flex:1">工作区需要处理：{health.message}。已有文档和数据库不会删除。</span>
                        <button class="rm-btn rm-btn-sm" type="button" on:click={repair}>立即修复</button>
                    </div>
                {/if}
                {#if view === "home"}
                    <HomeView {contacts} {birthdays} {stale} anniversaries={anniversaryInfo} {birthdayRange} onBirthdayRangeChange={(value) => (birthdayRange = value)} {recentContactList} {recentCount} {recentRange} onRecentRangeChange={(value) => (recentRange = value)} onOpen={openPerson} onNavigate={() => navigate("people")} />
                {:else if view === "calendar"}
                    <CalendarView {contacts} anniversaries={anniversaryStore} interactions={store} onOpenContact={openPerson} onAddInteraction={openCalendarInteraction} onDeleteInteractions={deleteCalendarInteractions} />
                {:else if view === "people"}
                    <PeopleView
                        contacts={filteredContacts}
                        interactions={store}
                        total={contacts.length}
                        query={settledQuery}
                        group={groupFilter}
                        {groups}
                        {layout}
                        {sortMode}
                        {backlinkCounts}
                        {cardFields}
                        {sortDirection}
                        selectedItemId={selected?.itemId ?? ""}
                        onGroupChange={(value) => (groupFilter = value)}
                        onSortChange={setSort}
                        onSortDirectionChange={setSortDirection}
                        onLayoutChange={setLayout}
                        selfDocId={settings.selfDocId}
                        onOpen={openPerson}
                        onOpenDoc={openDocById}
                        onBacklinkInteraction={openBacklinkInteraction}
                        onAdd={startCreate}
                        onEdit={startEdit}
                        onDelete={(contact) => removePerson(contact, false)}
                    />
                {:else if view === "graph"}
                    <GraphView {contacts} {organizations} {memberships} selfDocId={settings.selfDocId} searchQuery={graphQuery} onOpenPerson={openPerson} onOpenOrg={openOrg} />
                {:else if view === "map"}
                    <MapView {contacts} {organizations} {memberships} {mapProvider} mapDefaultRegion={settings.mapDefaultRegion} bind:query={mapQuery} onClearFilters={clearMapFilters} onOpenContact={openPerson} onOpenOrg={(orgId) => { const org = organizations.find((item) => item.id === orgId); if (org) openOrg(org); }} onResolveHomeGeo={resolveHomeGeo} onResolveWorkGeo={resolveWorkGeo} />
                {:else if view === "orgs"}
                    <OrgsView {organizations} {contacts} {memberships} {mapProvider} bind:query={orgQuery} onClearFilters={clearOrgFilters} onOpenOrg={openOrg} onCreate={startCreateOrg} />
                {:else}
                    <SettingsView
                        {settings}
                        {health}
                        {contacts}
                        selfDocId={settings.selfDocId}
                        onSelfChange={setSelf}
                        onSave={saveReminderSettings}
                        onRepair={repair}
                        onReinitialize={reinitialize}
                        onBackup={() => writeBackupNow(true)}
                        onRestore={restoreFromBackup}
                        backupBusy={backupBusy}
                        syncingInteractionDocs={syncingInteractionDocs}
                        onSyncInteractionDocs={syncAllInteractionDocsNow}
                        onExportVCard={exportVCard}
                        onExportJson={exportJson}
                        onImport={() => (importOpen = true)}
                        onOpenHost={() => openDocById(settings.hostDocId)}
                        onRenameNotebook={renameWorkspaceNotebook}
                        {themeColor}
                        onThemeChange={setThemeColor}
                        {mapProvider}
                        onMapProviderChange={setMapProvider}
                        {language}
                        onLanguageChange={setLanguage}
                        {cardFields}
                        onCardFieldsChange={setCardFields}
                        amapKey={settings.amapKey}
                        onAmapKeyChange={saveAmapKey}
                        mapDefaultRegion={settings.mapDefaultRegion}
                        onMapDefaultRegionChange={saveMapDefaultRegion}
                    />
                {/if}
            </div>
        </main>
    </div>

    {#if calendarInteractionOpen}
        <Modal title="新建互动记录" showFooter={false} onClose={requestCloseCalendarInteraction}>
            <button slot="headerActions" class="rm-btn rm-btn-primary rm-btn-sm" type="submit" form="rm-calendar-interaction-form" disabled={calendarInteractionBusy}>
                {calendarInteractionBusy ? "保存中…" : "保存互动"}
            </button>
            {#key calendarInteractionKey}
                <CalendarInteractionForm
                    {contacts}
                    date={calendarInteractionDate}
                    preselectedDocIds={calendarInteractionPreselect}
                    initialNote={calendarInteractionInitialNote}
                    initialKind={calendarInteractionInitialKind}
                    busy={calendarInteractionBusy}
                    error={calendarInteractionError}
                    onSave={saveCalendarInteraction}
                    onDirtyChange={(dirty) => (calendarInteractionDirty = dirty)}
                />
            {/key}
        </Modal>
    {/if}

    {#if selected}
        {#key selected.itemId}
            <PersonDetail
                contact={selected}
                {contacts}
                {organizations}
                memberships={selectedMemberships}
                interactions={selectedInteractions}
                interactionParticipants={interactionParticipants}
                isSelf={selected.docId === settings.selfDocId}
                onClose={() => (selected = null)}
                onEdit={startEdit}
                onDelete={removePerson}
                onOpenDoc={openDocument}
                onAddInteraction={recordInteraction}
                onEditInteraction={editInteraction}
                onRemoveInteraction={deleteInteraction}
                onOpenRelated={openPerson}
                onOpenOrg={openOrg}
                onAddExperience={() => startAddExperience(selected)}
                anniversaries={selectedAnniversaries}
                ledger={selectedLedger}
                onAddAnniversary={() => startAddAnniversary(selected)}
                onEditAnniversary={startEditAnniversary}
                onDeleteAnniversary={deleteAnniversary}
                onAddLedger={() => startAddLedger(selected)}
                onEditLedger={startEditLedger}
                onDeleteLedger={deleteLedger}
                onToggleLedger={toggleLedger}
            />
        {/key}
    {/if}

    {#if formOpen}
        <Modal title={editing ? "编辑联系人" : "新建联系人"} showFooter={false} onClose={requestClosePersonForm}>
            <button slot="headerActions" class="rm-btn rm-btn-primary rm-btn-sm" type="submit" form="rm-person-form" disabled={formBusy}>
                {formBusy ? "保存中…" : editing ? "保存修改" : "创建联系人"}
            </button>
            {#key formKey}
                <PersonForm
                    draft={formDraft}
                    editing={Boolean(editing)}
                    {contacts}
                    duplicates={formDuplicates}
                    excludeItemId={editing?.itemId ?? ""}
                    busy={formBusy}
                    serverError={formError}
                    onSave={saveForm}
                    onCancel={requestClosePersonForm}
                    onDirtyChange={(dirty) => (formDirty = dirty)}
                    onCheckName={checkName}
                    {mapProvider}
                />
            {/key}
        </Modal>
    {/if}

    {#if orgFormOpen}
        <Modal title={orgEditing ? "编辑组织" : "新建组织"} showFooter={false} onClose={requestCloseOrgForm}>
            <button slot="headerActions" class="rm-btn rm-btn-primary rm-btn-sm" type="submit" form="rm-org-form" disabled={orgFormBusy}>
                {orgFormBusy ? "保存中…" : orgEditing ? "保存组织" : "创建组织"}
            </button>
            {#key orgFormKey}
                <OrgForm
                    organization={orgEditing}
                    busy={orgFormBusy}
                    error={orgFormError}
                    onSave={saveOrg}
                    onDirtyChange={(dirty) => (orgFormDirty = dirty)}
                    {mapProvider}
                />
            {/key}
        </Modal>
    {/if}

    {#if orgDetail}
        <OrgDetail
            organization={orgDetail}
            members={orgRows}
            busy={orgBusy}
            onClose={() => (orgDetail = null)}
            onEdit={startEditOrg}
            onDelete={deleteOrg}
            onEditMembership={openMembershipForm}
            onRemoveMember={removeOrgMember}
            onAddMembers={() => (orgPickerOpen = true)}
            {mapProvider}
        />
    {/if}

    {#if orgPickerOpen && orgDetail}
        <OrgPicker
            organization={orgDetail}
            candidates={orgCandidates}
            busy={orgBusy}
            onAdd={addOrgMembers}
            onClose={() => (orgPickerOpen = false)}
        />
    {/if}

    {#if personOrgPickerOpen && membershipContact}
        <OrgSelectDialog
            {organizations}
            onSelect={chooseExperienceOrg}
            onClose={() => (personOrgPickerOpen = false)}
        />
    {/if}

    {#if membershipFormOpen && membershipOrg && membershipContact}
        <Modal title={membershipEditing ? "编辑组织经历" : "添加组织经历"} showFooter={false} onClose={() => { if (!membershipBusy) membershipFormOpen = false; }}>
            {#key membershipKey}
                <MembershipForm
                    organization={membershipOrg}
                    contact={membershipContact}
                    membership={membershipEditing}
                    busy={membershipBusy}
                    error={membershipError}
                    onSave={saveMembership}
                    onCancel={() => { if (!membershipBusy) membershipFormOpen = false; }}
                />
            {/key}
        </Modal>
    {/if}

    {#if anniversaryFormOpen && anniversaryContact}
        <Modal title={anniversaryEditing ? "编辑纪念日" : "添加纪念日"} showFooter={false} onClose={() => { if (!anniversaryBusy) anniversaryFormOpen = false; }}>
            <button slot="headerActions" class="rm-btn rm-btn-primary rm-btn-sm" type="submit" form="rm-anniversary-form" disabled={anniversaryBusy}>
                {anniversaryBusy ? "保存中…" : anniversaryEditing ? "保存纪念日" : "添加纪念日"}
            </button>
            {#key anniversaryKey}
                <AnniversaryForm
                    contact={anniversaryContact}
                    anniversary={anniversaryEditing}
                    error={anniversaryError}
                    onSave={saveAnniversary}
                />
            {/key}
        </Modal>
    {/if}

    {#if ledgerFormOpen && ledgerContact}
        <Modal title={ledgerEditing ? "编辑往来账单" : "记一笔往来"} showFooter={false} onClose={() => { if (!ledgerBusy) ledgerFormOpen = false; }}>
            <button slot="headerActions" class="rm-btn rm-btn-primary rm-btn-sm" type="submit" form="rm-ledger-form" disabled={ledgerBusy}>
                {ledgerBusy ? "保存中…" : ledgerEditing ? "保存账单" : "记一笔"}
            </button>
            {#key ledgerKey}
                <LedgerForm
                    contact={ledgerContact}
                    entry={ledgerEditing}
                    error={ledgerError}
                    onSave={saveLedger}
                />
            {/key}
        </Modal>
    {/if}

    {#if importOpen && settings}
        <ImportDialog
            {plugin}
            {settings}
            {contacts}
            onClose={() => (importOpen = false)}
            onDone={() => { void refresh(); }}
        />
    {/if}

    {#if pendingClose}
        <Modal title="有未保存的修改" showFooter={false} onClose={() => (pendingClose = null)}>
            <p class="rm-hint" style="margin:0 0 14px">
                {pendingClose === "person" ? "联系人资料" : pendingClose === "org" ? "组织资料" : "互动记录"}还没有保存，要保存后再退出吗？
            </p>
            <div class="rm-unsaved-actions">
                <button class="rm-btn rm-btn-primary" type="button" on:click={savePendingClose}>保存并退出</button>
                <button class="rm-btn rm-btn-danger" type="button" on:click={discardPendingClose}>放弃修改</button>
                <button class="rm-btn" type="button" on:click={() => (pendingClose = null)}>继续编辑</button>
            </div>
        </Modal>
    {/if}

{/if}

{#if confirmState}
    <Modal title={confirmState.title} showFooter={false} onClose={() => answerConfirm(false)}>
        <p class="rm-confirm-message">{confirmState.message}</p>
        <div class="rm-unsaved-actions">
            <button class={confirmState.danger ? "rm-btn rm-btn-danger" : "rm-btn rm-btn-primary"} type="button" on:click={() => answerConfirm(true)}>{confirmState.confirmLabel}</button>
            <button class="rm-btn" type="button" on:click={() => answerConfirm(false)}>取消</button>
        </div>
    </Modal>
{/if}

<div class="rm-toasts">
    {#each toasts as toast (toast.id)}
        <div class="rm-toast {toast.kind}">{toast.text}</div>
    {/each}
</div>
</div>

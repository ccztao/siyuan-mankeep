/**
 * 人脉插件入口：生命周期、顶栏入口、工作台页签。
 * 业务在 services/，内核交互在 api/，UI 是 Svelte 组件。
 */
import { Dialog, Plugin, getFrontend, openTab, showMessage } from "siyuan";
import { mount, unmount } from "svelte";
import "./styles/index.scss";
import Workbench from "./ui/Workbench.svelte";

const TAB_TYPE = "workbench";

const ICON = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`;

interface TabState {
    element: HTMLElement;
    dispose?: () => void;
}

export default class RenmaiPlugin extends Plugin {
    private layoutReady = false;
    private tabStates = new Map<Element, TabState>();
    private mobileDialog: Dialog | null = null;
    private mobileInstance: ReturnType<typeof mount> | null = null;
    private mobileContainer: HTMLElement | null = null;

    async onload(): Promise<void> {
        const plugin = this;
        this.addTab({
            type: TAB_TYPE,
            init() {
                const state = this as unknown as TabState;
                if (state.dispose) return;
                const host = state.element;
                host.classList.add("rm-tab-host");
                const container = document.createElement("div");
                container.className = "rm-root";
                host.appendChild(container);
                const instance = mount(Workbench, { target: container, props: { plugin } });
                const dispose = () => {
                    try {
                        unmount(instance);
                    } catch {
                        /* 已卸载 */
                    }
                    container.remove();
                    state.dispose = undefined;
                    plugin.tabStates.delete(host);
                };
                state.dispose = dispose;
                plugin.tabStates.set(host, state);
            },
            destroy() {
                (this as unknown as TabState).dispose?.();
            },
        });

        this.addCommand({
            langKey: "openRenmai",
            langText: "打开 Mankeep",
            hotkey: "",
            callback: () => this.openWorkbench(),
        });

    }

    onLayoutReady(): void {
        if (this.layoutReady) return;
        this.addTopBar({
            icon: ICON,
            title: "Mankeep",
            position: "right",
            callback: () => this.openWorkbench(),
        });
        this.layoutReady = true;
    }

    onDataChanged(): void {
        window.dispatchEvent(new CustomEvent("renmai:data-changed"));
    }

    private openMobileWorkbench(): void {
        if (this.mobileDialog) {
            this.mobileDialog.destroy();
            this.mobileDialog = null;
            this.mobileInstance = null;
        }
        const dialog = new Dialog({
            title: "人脉",
            content: '<div class="rm-mobile-host" style="height:100%"></div>',
            width: "100%",
            height: "100%",
            destroyCallback: () => {
                if (this.mobileInstance) {
                    try { unmount(this.mobileInstance); } catch { /* 已卸载 */ }
                }
                this.mobileContainer?.remove();
                this.mobileContainer = null;
                this.mobileInstance = null;
                this.mobileDialog = null;
            },
        });
        dialog.element.classList.add("rm-mobile-dialog");
        const host = dialog.element.querySelector(".rm-mobile-host") as HTMLElement | null;
        if (host) {
            // 与桌面页签保持同一个 .rm-root 容器，CSS 变量和主题才能生效。
            const container = document.createElement("div");
            container.className = "rm-root";
            container.style.height = "100%";
            host.appendChild(container);
            this.mobileContainer = container;
            this.mobileInstance = mount(Workbench, { target: container, props: { plugin: this } });
        }
        this.mobileDialog = dialog;
    }

    async onunload(): Promise<void> {
        this.mobileDialog?.destroy();
        this.mobileDialog = null;
        this.mobileInstance = null;
        this.mobileContainer = null;
        for (const state of [...this.tabStates.values()]) state.dispose?.();
        this.tabStates.clear();
    }

    openWorkbench(): void {
        try {
            if (getFrontend().endsWith("mobile")) {
                this.openMobileWorkbench();
                return;
            }
            const opened = this.getOpenedTab()["workbench"] ?? [];
            const existing = opened[0];
            if (existing?.tab) {
                existing.tab.parent.switchTab(existing.tab.headElement);
                return;
            }
            openTab({
                app: this.app,
                custom: {
                    id: `${this.name}${TAB_TYPE}`,
                    title: "Mankeep",
                    icon: "iconUsers",
                },
            });
        } catch (error) {
            showMessage(`无法打开 Mankeep 工作台：${error instanceof Error ? error.message : String(error)}`, 6000, "error");
        }
    }
}

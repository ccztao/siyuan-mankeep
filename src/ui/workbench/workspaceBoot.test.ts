import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ContactsSettings } from "../../types";

vi.mock("../../services/workspace", () => ({
    workspaceAnchorExists: vi.fn(),
    checkWorkspace: vi.fn(),
    initializeWorkspace: vi.fn(),
    repairWorkspace: vi.fn(),
}));
import * as workspaceService from "../../services/workspace";
import { ensureWorkspace } from "./workspaceBoot";

const settings = { version: 1, notebookName: "Mankeep" } as ContactsSettings;

beforeEach(() => {
    vi.stubGlobal("window", globalThis);
    vi.clearAllMocks();
});

describe("ensureWorkspace", () => {
    it("uses existing healthy workspace without initializing", async () => {
        vi.mocked(workspaceService.workspaceAnchorExists).mockResolvedValue(true);
        vi.mocked(workspaceService.checkWorkspace).mockResolvedValue({ ok: true, missing: [], extra: [], hostExists: true, message: "ok" });
        const result = await ensureWorkspace({} as any, settings, vi.fn(), vi.fn());
        expect(result.settings).toBe(settings);
        expect(workspaceService.initializeWorkspace).not.toHaveBeenCalled();
    });

    it("does not create a new workspace when detection times out", async () => {
        vi.useFakeTimers();
        vi.mocked(workspaceService.workspaceAnchorExists).mockImplementation(() => new Promise(() => {}));
        const promise = ensureWorkspace({} as any, settings, vi.fn(), vi.fn());
        const assertion = expect(promise).rejects.toThrow("无法确认旧工作区是否存在");
        await vi.advanceTimersByTimeAsync(10_000);
        await assertion;
        expect(workspaceService.initializeWorkspace).not.toHaveBeenCalled();
        vi.useRealTimers();
    });

    it("creates a new workspace only when the old host is confirmed missing and preserves preferences", async () => {
        vi.mocked(workspaceService.workspaceAnchorExists).mockResolvedValue(false);
        const loaded = { ...settings, selfDocId: "me", staleDays: 42, birthdayWindowDays: 15, amapKey: "key", mapDefaultRegion: "浙江省/杭州市" } as ContactsSettings;
        const fresh = { ...settings, hostDocId: "fresh", selfDocId: "", staleDays: 60, birthdayWindowDays: 30, amapKey: "", mapDefaultRegion: "" } as ContactsSettings;
        vi.mocked(workspaceService.initializeWorkspace).mockResolvedValue(fresh);
        vi.mocked(workspaceService.checkWorkspace).mockResolvedValue({ ok: true, missing: [], extra: [], hostExists: true, message: "ok" });
        const result = await ensureWorkspace({} as any, loaded, vi.fn(), vi.fn());
        expect(workspaceService.initializeWorkspace).toHaveBeenCalledOnce();
        expect(result.settings).toMatchObject({ hostDocId: "fresh", selfDocId: "me", staleDays: 42, birthdayWindowDays: 15, amapKey: "key", mapDefaultRegion: "浙江省/杭州市" });
    });
});

import { describe, expect, it, beforeEach } from "vitest";
import { clearDiagnostics, getDiagnosticReport, getDiagnostics, recordDiagnostic } from "./diagnostics";

beforeEach(() => clearDiagnostics());

describe("diagnostics", () => {
    it("records local entries and formats a report", () => {
        recordDiagnostic("boot", "正在检查工作区");
        recordDiagnostic("error", "example");
        expect(getDiagnostics()).toHaveLength(2);
        expect(getDiagnosticReport()).toContain("正在检查工作区");
        expect(getDiagnosticReport()).toContain("example");
    });
    it("caps the ring buffer", () => {
        for (let i = 0; i < 200; i += 1) recordDiagnostic("tick", String(i));
        expect(getDiagnostics().length).toBeLessThanOrEqual(120);
    });
});

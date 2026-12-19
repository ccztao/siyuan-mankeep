/**
 * Local SiYuan smoke test. Requires a running SiYuan stage server:
 *   SIYUAN_URL=http://127.0.0.1:6806 SIYUAN_TOKEN=... CHROME_PATH=/path/to/chrome pnpm e2e
 */
import { chromium } from "playwright-core";

const base = process.env.SIYUAN_URL?.replace(/\/$/, "");
const token = process.env.SIYUAN_TOKEN;
if (!base || !token) {
    console.error("Set SIYUAN_URL and SIYUAN_TOKEN before running the E2E smoke test.");
    process.exit(2);
}

const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_PATH || undefined,
    args: ["--no-sandbox", "--disable-gpu"],
});
const page = await browser.newPage({
    viewport: { width: 1500, height: 950 },
    extraHTTPHeaders: token ? { Authorization: `Token ${token}` } : {},
});
const errors = [];
page.on("pageerror", (error) => { errors.push(error.message); console.error("PAGE ERROR:", error.message); });
page.on("console", (message) => { if (message.type() === "error") console.error("CONSOLE ERROR:", message.text()); });

try {
    await page.goto(`${base}/stage/build/desktop/`, { waitUntil: "domcontentloaded", timeout: 30000 });
    await page.waitForTimeout(5000);
    const entry = page.locator('[data-topbar-entry*="siyuan-mankeep"]');
    if (!(await entry.count())) {
        // Fresh CI workspaces start with the plugin files installed but disabled.
        // Ask SiYuan to enable the already-installed plugin, then reload the stage page.
        const result = await page.evaluate(async (authToken) => {
            const headers = { "Content-Type": "application/json", ...(authToken ? { Authorization: `Token ${authToken}` } : {}) };
            const post = (path, body) => fetch(path, { method: "POST", headers, body: JSON.stringify(body) });
            await post("/api/setting/setBazaarPetalDisabled", { petalDisabled: false });
            await post("/api/setting/setBazaar", { trust: true });
            const response = await post("/api/petal/setPetalEnabled", { packageName: "siyuan-mankeep", enabled: true, frontend: "desktop" });
            return response.ok;
        }, token);
        if (!result) throw new Error("Could not enable Mankeep in the test workspace");
        await page.reload({ waitUntil: "domcontentloaded", timeout: 30000 });
        await page.waitForTimeout(10000);
        console.log("After enabling plugin, entries:", await page.locator("[data-topbar-entry]").evaluateAll((els) => els.map((el) => el.getAttribute("data-topbar-entry"))).then((items) => items.slice(-12)));
    }
    if (!(await entry.count())) throw new Error("Mankeep topbar entry not found (is the plugin enabled?)");
    await entry.click();
    await page.locator(".rm-root").first().waitFor({ timeout: 30000 });
    await page.waitForTimeout(8000);
    console.log("Boot status:", await page.locator(".rm-boot-status").allTextContents());
    await page.waitForFunction(() => Boolean(document.querySelector(".rm-wizard")) || document.querySelectorAll(".rm-root .rm-nav-item").length >= 7, { timeout: 120000 });
    // 空工作区首次打开：完成初始化向导，再检查主界面。
    if (await page.locator(".rm-wizard").count()) {
        await page.locator("#rm-notebook").fill("Mankeep");
        await page.getByRole("button", { name: /初始化 Mankeep 工作区/ }).click();
        await page.waitForTimeout(10000);
        const wizardError = (await page.locator(".rm-wizard .rm-error").allTextContents()).join(" | ");
        const wizardProgress = (await page.locator(".rm-wizard-progress").allTextContents()).join(" | ");
        console.log("Wizard after 10s:", wizardProgress, wizardError);
        if (wizardError) throw new Error(`Workspace initialization failed: ${wizardError}`);
        await page.locator(".rm-root .rm-nav-item").first().waitFor({ timeout: 180000 });
    } else {
        await page.waitForTimeout(1200);
    }
    const nav = page.locator(".rm-root .rm-nav-item");
    const count = await nav.count();
    if (count < 7) throw new Error(`Expected 7 Mankeep views, found ${count}`);
    for (let index = 0; index < 6; index += 1) {
        await nav.nth(index).click();
        await page.waitForTimeout(400);
    }
    const fatal = await page.locator(".rm-root .rm-error").allTextContents();
    if (fatal.length) throw new Error(`Mankeep error state: ${fatal.join(" | ")}`);
    if (errors.length) throw new Error(`Page errors: ${errors.join(" | ")}`);
    console.log("Mankeep E2E smoke passed: 6 views opened without page errors.");
} finally {
    await browser.close();
}

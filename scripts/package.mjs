import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, rmSync, statSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const dist = resolve(root, "dist");
const zip = resolve(root, "package.zip");
rmSync(zip, { force: true });
// 集市检查会拒绝以 . 开头的条目；macOS 的 .DS_Store 不能进入安装包。
execFileSync("zip", ["-qr", zip, ".", "-x", ".*", "-x", "*/.*"], { cwd: dist });
const entries = execFileSync("unzip", ["-Z1", zip], { encoding: "utf8" }).split("\n").filter(Boolean);
for (const required of ["plugin.json", "index.js", "icon.png", "README.md"]) {
    if (!entries.includes(required)) throw new Error(`package.zip is missing ${required}`);
}
const rootVersion = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8")).version;
const pluginVersion = JSON.parse(readFileSync(resolve(dist, "plugin.json"), "utf8")).version;
if (rootVersion !== pluginVersion) throw new Error(`version mismatch: package.json=${rootVersion}, plugin.json=${pluginVersion}`);
if (entries.some((entry) => entry.startsWith("."))) {
    rmSync(zip, { force: true });
    throw new Error("package.zip contains dot-prefixed entries");
}
const hash = createHash("sha256").update(readFileSync(zip)).digest("hex");
const size = statSync(zip).size;
console.log(`package.zip  ${(size / 1024).toFixed(1)} KB`);
console.log(`sha256      ${hash}`);

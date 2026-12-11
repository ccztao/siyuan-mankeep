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
const hash = createHash("sha256").update(readFileSync(zip)).digest("hex");
const size = statSync(zip).size;
console.log(`package.zip  ${(size / 1024).toFixed(1)} KB`);
console.log(`sha256      ${hash}`);

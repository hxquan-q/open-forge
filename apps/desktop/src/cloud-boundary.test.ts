// Modified by The Open Forge contributors.
/**
 * cloud 模块边界守卫：宿主代码不得直接依赖 cloud 内部实现，
 * 否则 lite 构建（VETTA_CLOUD_ENABLED=false）的死代码消除会失效。
 *
 * 允许的接触面：
 * - renderer：`@shared/components/cloud-slots`（懒加载槽位）与 `import type`
 * - main：`cloud-bridge.ts`（运行期挂载点）、main.ts 的 `import type` + 动态 import
 */
import { readdir, readFile } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

const SRC_ROOT = join(__dirname);

const READ_CONCURRENCY = 32;

async function listSourceFiles(dir: string): Promise<string[]> {
	const entries = await readdir(dir, { recursive: true });
	return entries
		.filter((entry) => {
			const posix = entry.split(sep).join("/");
			return (
				/\.(ts|tsx)$/.test(posix) && !/\.test\.(ts|tsx)$/.test(posix) && !posix.split("/").includes("node_modules")
			);
		})
		.map((entry) => join(dir, entry));
}

function toPosix(path: string): string {
	return path.split(sep).join("/");
}

interface Violation {
	file: string;
	line: number;
	text: string;
}

function scanFileLines(rel: string, lines: readonly string[]): Violation[] {
	const violations: Violation[] = [];
	const inRendererCloud = rel.startsWith("renderer/cloud/");
	const inMainCloud = rel.startsWith("main/cloud/");
	const isSlots = rel === "renderer/shared/components/cloud-slots.tsx";
	const isMainEntry = rel === "main/main.ts";
	if (inRendererCloud || inMainCloud || isSlots) return violations;

	lines.forEach((text, index) => {
		const trimmed = text.trim();
		// import type 不参与运行时依赖，允许（如 theme registry / main.ts 的句柄类型）
		if (trimmed.startsWith("import type ")) return;
		// renderer 宿主：禁止静态引用 @cloud/**
		if (rel.startsWith("renderer/") && /from\s+["']@cloud\//.test(trimmed)) {
			violations.push({ file: rel, line: index + 1, text: trimmed });
			return;
		}
		// main 宿主：禁止引用 cloud/ 内部（cloud-bridge 是唯一合法挂载点）
		if (rel.startsWith("main/") && /from\s+["'][./]*cloud\//.test(trimmed)) {
			violations.push({ file: rel, line: index + 1, text: trimmed });
			return;
		}
		// 动态 import 只允许 main.ts（构建期常量折叠的加载点）
		if (!isMainEntry && /import\(\s*["'][^"']*\/cloud\//.test(trimmed)) {
			violations.push({ file: rel, line: index + 1, text: trimmed });
		}
	});
	return violations;
}

async function findViolations(): Promise<Violation[]> {
	const files = await listSourceFiles(SRC_ROOT);
	const violations: Violation[] = [];
	// 全量守卫必须读完所有宿主源码；分批异步读取让出事件循环，避免桌面套件高并发时被同步 IO 拖过默认超时。
	for (let offset = 0; offset < files.length; offset += READ_CONCURRENCY) {
		const batch = files.slice(offset, offset + READ_CONCURRENCY);
		const results = await Promise.all(
			batch.map(async (file) => {
				const rel = toPosix(relative(SRC_ROOT, file));
				return scanFileLines(rel, (await readFile(file, "utf8")).split("\n"));
			}),
		);
		violations.push(...results.flat());
	}
	return violations;
}

describe("cloud 模块边界", () => {
	it("宿主代码不直接 import cloud 内部实现", async () => {
		expect(await findViolations()).toEqual([]);
	});
});

// Modified by The Open Forge contributors.

import { execFileSync, spawn, spawnSync } from "node:child_process";
import {
	chmodSync,
	existsSync,
	lstatSync,
	mkdirSync,
	mkdtempSync,
	readdirSync,
	readFileSync,
	realpathSync,
	statSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { resolveWindowsGitBash, toLoopbackRemotePath } from "./testing.js";

const IS_WINDOWS = process.platform === "win32";
/** 真实 POSIX shell：Windows 用语义验收过的 Git Bash，POSIX 用 /bin/sh。 */
const SH = IS_WINDOWS ? resolveWindowsGitBash() : "/bin/sh";
/** 命令里的 $SHELL 必须是远端 shell 的绝对路径：Node 环境的 PATH 里未必有裸 `bash`。 */
const LOGIN_SHELL = IS_WINDOWS ? "/usr/bin/bash" : "/bin/sh";
/** 交给 shell 的本机路径统一 MSYS 根形式（/c/…），与输出镜头一致。 */
const shPath = (path: string): string => (IS_WINDOWS ? toLoopbackRemotePath(path) : path);

import { parseRemoteDirectoryListing } from "./directory-listing.js";
import {
	buildCreateEntryCommand,
	buildKillCommand,
	buildListDirectoryCommand,
	buildListFilesRecursiveCommand,
	buildRemoteCommand,
	buildRemoteScript,
	buildStatCommand,
	buildUploadFileCommand,
	buildWriteFileCommand,
	quoteShellArgument,
	REMOTE_ENTRY_EXISTS_EXIT_CODE,
	wrapForLoginShell,
} from "./remote-command.js";

describe("quoteShellArgument", () => {
	it("中和掉远端 shell 会解释的每一类元字符", () => {
		// 路径来自用户选目录、模型给的参数和远端目录列表，任何一类漏掉都是任意命令执行。
		const cases = [
			"$(whoami)",
			"`id`",
			"a; rm -rf /",
			"a && rm -rf /",
			"a | tee /tmp/x",
			"a > /tmp/x",
			"$HOME",
			"a\nrm -rf /",
			"*",
			"~/secret",
			"a\\b",
		];
		for (const value of cases) {
			expect(quoteShellArgument(value)).toBe(`'${value}'`);
		}
	});

	it("用闭合再重开的方式处理单引号，引号逃不出字面量", () => {
		expect(quoteShellArgument("it's")).toBe("'it'\\''s'");
		// 经典逃逸尝试：靠一个单引号结束引用，后面接命令。
		expect(quoteShellArgument("'; rm -rf / #")).toBe("''\\''; rm -rf / #'");
	});

	it("保留空串与空白", () => {
		expect(quoteShellArgument("")).toBe("''");
		expect(quoteShellArgument("a b")).toBe("'a b'");
	});
});

describe("wrapForLoginShell（经各种登录 shell 解释一遍）", () => {
	// sshd 拿账号的登录 shell 解释整条命令串。合同是：无论那是哪种 shell，最后交给 /bin/sh
	// 的都是原来那条命令行，一个字节都不差。
	const loginShells = [
		"/bin/sh",
		"/bin/bash",
		"/bin/zsh",
		"/bin/dash",
		"/bin/csh",
		"/bin/tcsh",
		"/usr/bin/fish",
		"/opt/homebrew/bin/fish",
		"/usr/local/bin/fish",
	].filter((shell) => process.platform !== "win32" && existsSync(shell));
	const tricky = [
		"uname -s && uname -m",
		// biome-ignore lint/suspicious/noTemplateCurlyInString: 远端 shell 语法。
		'printf %s "${HOME:?no home}"',
		"echo 'it'\"'\"'s' \"$((1 + 2))\" `echo tick` 50% \\n back\\\\slash; echo hi!",
		"-n starts with a dash",
		"line one\nline\ttwo\n\nlast 中文路径",
	];

	it.each(loginShells)("%s 下原样还原", (loginShell) => {
		for (const command of tricky) {
			const wrapped = wrapForLoginShell(`printf '%s' ${quoteShellArgument(command)}`);
			const result = spawnSync(loginShell, ["-c", wrapped], { encoding: "utf8" });
			expect({ command, stdout: result.stdout, stderr: result.stderr }).toEqual({
				command,
				stdout: command,
				stderr: "",
			});
		}
	});

	it.skipIf(!existsSync("/bin/csh"))("登录 shell 为 csh 时，用户命令改由 /bin/sh -l 执行，POSIX 语法照常生效", () => {
		const dir = realpathSync(mkdtempSync(join(tmpdir(), "vetta-csh-")));
		const command = buildRemoteCommand('echo "$FOO $(pwd)" 2>&1; exit 3', { cwd: dir, env: { FOO: "x" } });
		const result = spawnSync("/bin/csh", ["-c", wrapForLoginShell(command)], {
			encoding: "utf8",
			env: { ...process.env, SHELL: "/bin/csh" },
		});
		expect(result.stderr).toBe("");
		expect(result.stdout).toBe(`x ${dir}\n`);
		expect(result.status).toBe(3);
	});

	it("单行且没有特殊字符的命令保持原样可读，远端 ps 里看得懂", () => {
		expect(wrapForLoginShell("cat -- '/srv/a b.txt'")).toBe(`/bin/sh -c 'cat -- '\\''/srv/a b.txt'\\'''`);
	});
});

describe("buildRemoteCommand（在真实 /bin/sh 上执行）", () => {
	// 引用有两层，断言字符串只能证明「长得像」。真正的合同是：交给 shell 之后，用户命令
	// 在正确的目录里、由登录 shell 执行，退出码原样回来。
	const run = (remoteCommand: string, env: NodeJS.ProcessEnv = {}) =>
		spawnSync(SH, ["-c", remoteCommand], { encoding: "utf8", env: { ...process.env, ...env } });

	it("走账号的登录 shell，让 nvm、pyenv 这类只改 profile 的 PATH 生效", () => {
		const dir = mkdtempSync(join(tmpdir(), "vetta-shell-"));
		const fakeShell = join(dir, "fake-shell");
		writeFileSync(fakeShell, '#!/bin/sh\nprintf "%s|" "$@"\n');
		chmodSync(fakeShell, 0o755);
		expect(run(buildRemoteCommand("node -v"), { SHELL: fakeShell }).stdout).toBe("-l|-c|node -v|");
	});

	it("cd 与用户命令作为一个整体执行，&& 不会落到外层", () => {
		// 直接把 `cd x && cmd` 摊在 -c 外面，cmd 就跑在了家目录而不是项目里。
		const dir = realpathSync(mkdtempSync(join(tmpdir(), "vetta it's-")));
		const result = run(buildRemoteCommand("pwd; exit 3", { cwd: shPath(dir) }), { SHELL: LOGIN_SHELL });
		// Windows 镜头：cd 到 MSYS 根形式后 pwd 输出同形式（/c/…），与转换值直接可比。
		const expectedPwd = IS_WINDOWS ? shPath(dir) : dir;
		expect(result.stdout.trim()).toBe(expectedPwd);
		expect(result.status).toBe(3);
	});

	it("带 processToken 时退出码照旧，结束后不留记号文件", () => {
		const tmp = mkdtempSync(join(tmpdir(), "vetta-token-"));
		const result = run(buildRemoteCommand("exit 7", { processToken: "vetta-exec-t1" }), {
			SHELL: LOGIN_SHELL,
			TMPDIR: shPath(tmp),
		});
		expect(result.status).toBe(7);
		expect(readdirSync(tmp)).toEqual([]);
	});

	it("processToken 只能是文件名，不能借它写到别处", () => {
		expect(() => buildRemoteCommand("ls", { processToken: "../x" })).toThrow(/Invalid remote process token/);
		expect(() => buildKillCommand("a b")).toThrow(/Invalid remote process token/);
	});
});

// 进程组终止（kill -TERM -PGID、setsid 会话语义）是 POSIX 独有；Windows 回环没有
// 对应语义，显式交给 POSIX CI 覆盖（TASK-0168：不得静默当作已测试）。
describe.skipIf(IS_WINDOWS)("buildKillCommand（在真实 /bin/sh 上执行）", () => {
	it("连同派生的子进程一起杀掉——只杀领头进程会把 dev server 留成孤儿", async () => {
		const tmp = mkdtempSync(join(tmpdir(), "vetta-kill-"));
		const env = { ...process.env, SHELL: "/bin/sh", TMPDIR: tmp };
		const marker = join(tmp, "child.pid");
		// detached 让它自成一个会话，与 sshd 为无 pty 会话做的 setsid() 同构。
		const child = spawn(
			"/bin/sh",
			[
				"-c",
				buildRemoteCommand(`sh -c 'echo $$ > ${marker}; sleep 60' & sleep 60`, { processToken: "vetta-exec-k1" }),
			],
			{ env, detached: true, stdio: "ignore" },
		);
		const exited = new Promise<void>((resolve) => child.on("exit", () => resolve()));
		await vi.waitFor(() => expect(existsSync(marker) && readFileSync(marker, "utf8").trim()).toBeTruthy());
		const grandchildPid = Number(readFileSync(marker, "utf8").trim());

		execFileSync("/bin/sh", ["-c", buildKillCommand("vetta-exec-k1")], { env });

		await exited;
		await vi.waitFor(() => expect(() => process.kill(grandchildPid, 0)).toThrow());
		expect(readdirSync(tmp)).toEqual(["child.pid"]);
	}, 15000);

	it("命令不在自己的会话里时只记单个进程，绝不整组终止——那个组里还有别人", async () => {
		// 回归：没有 setsid 的环境下，记到的进程组是启动者的组；整组 TERM 会把同组的其它进程
		// （这里就是测试运行器自己）一并杀掉。
		const tmp = mkdtempSync(join(tmpdir(), "vetta-kill-"));
		const env = { ...process.env, SHELL: "/bin/sh", TMPDIR: tmp };
		const child = spawn("/bin/sh", ["-c", buildRemoteCommand("sleep 60", { processToken: "vetta-exec-k2" })], {
			env,
			stdio: "ignore",
		});
		const exited = new Promise<void>((resolve) => child.on("exit", () => resolve()));
		await vi.waitFor(() => expect(existsSync(join(tmp, "vetta-exec-k2"))).toBe(true));
		expect(readFileSync(join(tmp, "vetta-exec-k2"), "utf8")).toMatch(/^p\d+$/);

		execFileSync("/bin/sh", ["-c", buildKillCommand("vetta-exec-k2")], { env });

		await exited; // 走到这里说明被杀的只是那条命令，而不是我们自己。
	});

	it("记号文件不存在或内容不是进程号时什么都不做", () => {
		const tmp = mkdtempSync(join(tmpdir(), "vetta-kill-"));
		const env = { ...process.env, TMPDIR: tmp };
		expect(() => execFileSync("/bin/sh", ["-c", buildKillCommand("vetta-exec-none")], { env })).not.toThrow();
		// `kill -- -1` 会杀掉该用户的全部进程，必须被挡在外面。
		writeFileSync(join(tmp, "vetta-exec-bad"), "g1");
		expect(() => execFileSync("/bin/sh", ["-c", buildKillCommand("vetta-exec-bad")], { env })).not.toThrow();
	});
});

describe("buildRemoteScript", () => {
	it("cd 用 && 连接，目录不存在就整条失败而不是落到家目录执行", () => {
		expect(buildRemoteScript("npm test", { cwd: "/srv/app" })).toBe("cd '/srv/app' && npm test");
	});

	it("工作目录里的引号不会把命令截断", () => {
		expect(buildRemoteScript("ls", { cwd: "/srv/it's here" })).toBe("cd '/srv/it'\\''s here' && ls");
	});

	it("环境变量值被引用，变量名非法时拒绝构造", () => {
		expect(buildRemoteScript("go build", { env: { GOFLAGS: "-tags 'a b'" } })).toBe(
			"export GOFLAGS='-tags '\\''a b'\\''' && go build",
		);
		expect(() => buildRemoteScript("ls", { env: { "A;B": "x" } })).toThrow("Invalid environment variable name");
	});
});

describe("buildListDirectoryCommand", () => {
	it("按远端 stat 方言选格式，不在远端用 || 试错", () => {
		// 试错会在第一条命令部分成功时给出半截输出，解析不出来也发现不了。
		expect(buildListDirectoryCommand("/srv", "gnu")).toContain("stat -c '");
		expect(buildListDirectoryCommand("/srv", "bsd")).toContain("-f ");
		expect(buildListDirectoryCommand("/srv", "gnu")).not.toContain("||");
	});

	it("目录路径被引用", () => {
		expect(buildListDirectoryCommand("/srv/a b", "gnu")).toContain("cd '/srv/a b'");
	});

	it("锁死 C locale，否则中文系统上 stat 会输出「目录」而不是 directory", () => {
		// 现场故障：远端是中文 locale，每个条目都被判成未知类型，目录列表显示为空，
		// 而且没有任何报错——从现象完全反推不到原因。
		expect(buildListDirectoryCommand("/srv", "gnu")).toContain("LC_ALL=C");
		expect(buildStatCommand("/srv/app", "gnu")).toContain("LC_ALL=C");
	});

	it("用 env 设置 locale，而不是 POSIX 的前缀赋值", () => {
		// `LC_ALL=C cmd` 是 POSIX shell 语法，远端登录 shell 若是 fish 就会报错；
		// `env` 在任何 shell 里都只是一个普通命令。
		expect(buildListDirectoryCommand("/srv", "gnu")).toContain("env LC_ALL=C");
	});
});

// 探测本机是否允许无特权建符号链接；Windows 默认策略下通常不行。
function canCreateSymlink(): boolean {
	if (!canCreateSymlink.cached) {
		const dir = mkdtempSync(join(tmpdir(), "vetta-sym-probe-"));
		try {
			writeFileSync(join(dir, "a"), "x");
			symlinkSync(join(dir, "a"), join(dir, "l"));
			canCreateSymlink.cached = true;
		} catch {
			canCreateSymlink.cached = false;
		}
	}
	return canCreateSymlink.cached;
}
canCreateSymlink.cached = false;

describe("buildWriteFileCommand（在真实 /bin/sh 上执行）", () => {
	// 这段脚本的正确性取决于 shell 的真实语义（截断是否保留 mode、mv 对符号链接做什么），
	// 断言字符串证明不了任何事，所以直接在本机 sh 上跑。
	function write(target: string, content: string): void {
		execFileSync(SH, ["-c", buildWriteFileCommand(shPath(target), ".vetta-tmp-test")], { input: content });
	}

	it("新文件直接落盘，不留临时文件", () => {
		const dir = mkdtempSync(join(tmpdir(), "vetta-write-"));
		write(join(dir, "a b'c.txt"), "hello");
		expect(readFileSync(join(dir, "a b'c.txt"), "utf8")).toBe("hello");
		expect(readdirSync(dir)).toEqual(["a b'c.txt"]);
	});

	// MSYS 挂载（noacl）上 chmod/stat 只是模拟，无法证明权限位语义——交给 POSIX CI。
	it.skipIf(IS_WINDOWS)("覆盖可执行脚本后仍然可执行", () => {
		const dir = mkdtempSync(join(tmpdir(), "vetta-write-"));
		const script = join(dir, "run.sh");
		writeFileSync(script, "old");
		chmodSync(script, 0o755);
		write(script, "new");
		expect(readFileSync(script, "utf8")).toBe("new");
		expect(statSync(script).mode & 0o777).toBe(0o755);
	});

	// 建符号链接在 Windows 默认策略下需要特权；无权限时显式失败而非静默跳过。
	it.skipIf(IS_WINDOWS && !canCreateSymlink())("写符号链接时改的是它指向的文件，链接本身保持为链接", () => {
		const dir = mkdtempSync(join(tmpdir(), "vetta-write-"));
		const real = join(dir, "real.txt");
		const link = join(dir, "link.txt");
		writeFileSync(real, "old");
		symlinkSync(real, link);
		write(link, "new");
		expect(lstatSync(link).isSymbolicLink()).toBe(true);
		expect(readFileSync(real, "utf8")).toBe("new");
	});

	it("目录不存在时失败，且不留下临时文件", () => {
		const dir = mkdtempSync(join(tmpdir(), "vetta-write-"));
		expect(() => write(join(dir, "missing", "a.txt"), "x")).toThrow();
		expect(readdirSync(dir)).toEqual([]);
	});
});

describe("buildUploadFileCommand（在真实 /bin/sh 上执行）", () => {
	// 与 writeFile 同一条原子写骨架，多出的 wc 校验只能靠真跑验证：stdin 比 expectedBytes
	// 短（等价于上传中途取消后的 EOF）必须以非零退出收场，且目标文件保持原样。
	function upload(target: string, content: string, expectedBytes: number): number {
		const result = spawnSync(SH, ["-c", buildUploadFileCommand(shPath(target), expectedBytes, ".vetta-tmp-test")], {
			input: content,
		});
		return result.status ?? -1;
	}

	it("字节数吻合时整份落盘，不留临时文件", () => {
		const dir = mkdtempSync(join(tmpdir(), "vetta-upload-"));
		const target = join(dir, "a b'c.txt");
		expect(upload(target, "hello", 5)).toBe(0);
		expect(readFileSync(target, "utf8")).toBe("hello");
		expect(readdirSync(dir)).toEqual(["a b'c.txt"]);
	});

	it("空文件按 0 字节校验通过", () => {
		const dir = mkdtempSync(join(tmpdir(), "vetta-upload-"));
		const target = join(dir, "empty.txt");
		expect(upload(target, "", 0)).toBe(0);
		expect(readFileSync(target, "utf8")).toBe("");
	});

	it("stdin 比 expectedBytes 短时目标保持原样，临时文件被清理", () => {
		const dir = mkdtempSync(join(tmpdir(), "vetta-upload-"));
		const target = join(dir, "keep.txt");
		writeFileSync(target, "original");
		expect(upload(target, "half", 10)).not.toBe(0);
		expect(readFileSync(target, "utf8")).toBe("original");
		expect(readdirSync(dir)).toEqual(["keep.txt"]);
	});
});

describe("stat 的格式串对精简系统同样有效", () => {
	const gnuCommands = [buildStatCommand("/srv/app", "gnu"), buildListDirectoryCommand("/srv/app", "gnu")];

	it("GNU 侧用 -c 而不是 --printf——busybox 的 stat 不认后者", () => {
		// 回归：远端是 Alpine 这类 busybox 系统时，`--printf` 报 unrecognized option，
		// 文件树全空、读写全报文件不存在。`-c` 两家都认。
		for (const command of gnuCommands) {
			expect(command).not.toContain("--printf");
			expect(command).toMatch(/stat(?: -L)? -c '/);
		}
	});

	it("字段分隔用真实制表符，而不是反斜杠 t——只有 --printf 会解释转义", () => {
		for (const command of [...gnuCommands, buildStatCommand("/srv/app", "bsd")]) {
			expect(command).toContain("\t");
			// 字面的反斜杠加 t 会被 -c 与 -f 原样输出，整行随即解析不出字段。
			expect(command).not.toContain("\\t");
		}
	});
});

describe("stat 与目录列举（在真实 shell 上执行并解析）", () => {
	// 格式串的转义规则 GNU 与 BSD 不同，只有真的跑一遍才知道输出能不能被解析。
	const flavor = process.platform === "darwin" ? "bsd" : "gnu";
	const run = (command: string): string => execFileSync(SH, ["-c", command], { encoding: "utf8" });

	it("本机这一家的 stat 输出能被解析成条目", () => {
		const dir = mkdtempSync(join(tmpdir(), "vetta-stat-"));
		writeFileSync(join(dir, "a b.txt"), "hello");
		mkdirSync(join(dir, "src"));

		const entries = parseRemoteDirectoryListing(run(buildListDirectoryCommand(shPath(dir), flavor)));
		expect(entries.map((entry) => [entry.name, entry.kind]).sort()).toEqual([
			["a b.txt", "file"],
			["src", "directory"],
		]);
		expect(entries.find((entry) => entry.name === "a b.txt")?.sizeBytes).toBe(5);

		expect(parseRemoteDirectoryListing(run(buildStatCommand(shPath(dir), flavor)))[0]?.kind).toBe("directory");
		expect(run(buildStatCommand(shPath(join(dir, "missing")), flavor))).toBe("");
	});
});

describe("文件树操作（在真实 shell 上执行）", () => {
	const run = (command: string) => spawnSync(SH, ["-c", command], { encoding: "utf8" });

	it("独占创建：新建成功，目标已存在时用约定的退出码拒绝且不动原文件", () => {
		const dir = mkdtempSync(join(tmpdir(), "vetta-create-"));
		expect(run(buildCreateEntryCommand(shPath(join(dir, "it's new.txt")), "file")).status).toBe(0);
		expect(readFileSync(join(dir, "it's new.txt"), "utf8")).toBe("");
		expect(run(buildCreateEntryCommand(shPath(join(dir, "src")), "directory")).status).toBe(0);
		expect(statSync(join(dir, "src")).isDirectory()).toBe(true);

		writeFileSync(join(dir, "keep.txt"), "precious");
		expect(run(buildCreateEntryCommand(shPath(join(dir, "keep.txt")), "file")).status).toBe(
			REMOTE_ENTRY_EXISTS_EXIT_CODE,
		);
		expect(run(buildCreateEntryCommand(shPath(join(dir, "src")), "directory")).status).toBe(
			REMOTE_ENTRY_EXISTS_EXIT_CODE,
		);
		expect(readFileSync(join(dir, "keep.txt"), "utf8")).toBe("precious");
	});

	it("递归列举跳过点开头的条目与忽略目录，且不会因为起点是 . 而把整棵树剪掉", () => {
		const dir = mkdtempSync(join(tmpdir(), "vetta-walk-"));
		for (const sub of ["src/deep", "node_modules/pkg", ".git"]) mkdirSync(join(dir, sub), { recursive: true });
		writeFileSync(join(dir, "README.md"), "");
		writeFileSync(join(dir, "src/deep/a b.ts"), "");
		writeFileSync(join(dir, "node_modules/pkg/index.js"), "");
		writeFileSync(join(dir, ".git/config"), "");
		writeFileSync(join(dir, ".env"), "");

		const command = buildListFilesRecursiveCommand(shPath(dir), {
			ignoredDirectoryNames: ["node_modules"],
			limit: 100,
		});
		expect(run(command).stdout.trim().split("\n").sort()).toEqual(["./README.md", "./src/deep/a b.ts"]);
	});

	it("递归列举到达上限就停", () => {
		const dir = mkdtempSync(join(tmpdir(), "vetta-walk-"));
		for (let index = 0; index < 5; index++) writeFileSync(join(dir, `f${index}.txt`), "");
		const command = buildListFilesRecursiveCommand(shPath(dir), { ignoredDirectoryNames: [], limit: 2 });
		expect(run(command).stdout.trim().split("\n")).toHaveLength(2);
	});

	it("按文件名筛选时上限只算命中项，忽略目录里的同名文件不会混进来", () => {
		const dir = mkdtempSync(join(tmpdir(), "vetta-walk-"));
		for (const sub of ["a/src", "b", "node_modules/x"]) mkdirSync(join(dir, sub), { recursive: true });
		for (let index = 0; index < 5; index++) writeFileSync(join(dir, `a/src/f${index}.ts`), "");
		writeFileSync(join(dir, "a/package.json"), "");
		writeFileSync(join(dir, "b/Makefile"), "");
		writeFileSync(join(dir, "node_modules/x/package.json"), "");

		const command = buildListFilesRecursiveCommand(shPath(dir), {
			ignoredDirectoryNames: ["node_modules"],
			limit: 2,
			names: ["package.json", "Makefile"],
		});
		expect(run(command).stdout.trim().split("\n").sort()).toEqual(["./a/package.json", "./b/Makefile"]);
	});
});

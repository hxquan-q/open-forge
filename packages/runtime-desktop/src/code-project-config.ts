// Copyright The Open Forge contributors.
const gitKeys = ["sshUrl", "httpsUrl", "devMergeBranch", "privateBranch", "notes"] as const;
const environmentKeys = ["name", "url", "username", "password", "notes"] as const;
const serverKeys = ["name", "os", "host", "username", "password", "notes"] as const;
const compatibleServerKeys = [...serverKeys, "distFolder", "sharedFolder"] as const;

type Fields<K extends readonly string[]> = Partial<Record<K[number], string>>;
export type CodeProjectConfig = {
	version: 1;
	git: Fields<typeof gitKeys>;
	environments: Fields<typeof environmentKeys>[];
	servers: Fields<typeof serverKeys>[];
	notes: string;
};

export interface CodeProjectConfigPreview {
	config: CodeProjectConfig;
	unreviewed?: string;
}

export class CodeProjectConfigError extends Error {
	constructor(readonly code: "invalid" | "version" | "projection" | "unsaved") {
		super(code);
	}
}

export function emptyCodeProjectConfig(): CodeProjectConfig {
	return { version: 1, git: {}, environments: [], servers: [], notes: "" };
}

function object(value: unknown): value is Record<string, unknown> {
	return value !== null && typeof value === "object" && !Array.isArray(value);
}

function fields<K extends string>(value: unknown, keys: readonly K[]): Partial<Record<K, string>> {
	if (!object(value) || Object.keys(value).some((key) => !keys.some((known) => known === key))) {
		throw new CodeProjectConfigError("invalid");
	}
	const result: Partial<Record<K, string>> = {};
	for (const key of keys) {
		const field = value[key];
		if (field === undefined) continue;
		if (typeof field !== "string") throw new CodeProjectConfigError("invalid");
		result[key] = field;
	}
	return result;
}

function normalizeServer({
	distFolder,
	sharedFolder,
	...server
}: Fields<typeof compatibleServerKeys>): Fields<typeof serverKeys> {
	// Keep the former field labels as part of the migrated user data.
	const directories = [
		distFolder?.trim() ? `前端资源目录: ${distFolder}` : undefined,
		sharedFolder?.trim() ? `本机共享文件夹: ${sharedFolder}` : undefined,
	].filter(Boolean);
	if (directories.length) server.notes = [server.notes, directories.join("\n")].filter(Boolean).join("\n\n");
	return server;
}

export function validateCodeProjectConfig(value: unknown): CodeProjectConfig {
	if (!object(value) || !("version" in value)) throw new CodeProjectConfigError("invalid");
	if (value.version !== 1) throw new CodeProjectConfigError("version");
	if (
		Object.keys(value).some((key) => !["version", "git", "environments", "servers", "notes"].includes(key)) ||
		!Array.isArray(value.environments) ||
		!Array.isArray(value.servers) ||
		typeof value.notes !== "string"
	)
		throw new CodeProjectConfigError("invalid");
	return {
		version: 1,
		git: fields(value.git, gitKeys),
		environments: value.environments.map((row: unknown) => fields(row, environmentKeys)),
		servers: value.servers.map((row: unknown) => normalizeServer(fields(row, compatibleServerKeys))),
		notes: value.notes,
	};
}

export function parseConfigJson(text: string): unknown {
	try {
		return JSON.parse(text.replace(/^\uFEFF/, ""));
	} catch {
		throw new CodeProjectConfigError("invalid");
	}
}

function copyLegacyFields<K extends string>(
	row: Record<string, unknown>,
	keys: readonly K[],
	aliases: Partial<Record<K, string>> = {},
): Partial<Record<K, string>> {
	const result: Partial<Record<K, string>> = {};
	for (const key of keys) {
		const source = typeof row[key] === "string" ? key : (aliases[key] ?? key);
		const value = row[source];
		if (typeof value === "string") {
			result[key] = value;
			delete row[source];
		}
	}
	return result;
}

function legacyConfig(value: unknown[]): CodeProjectConfigPreview {
	const config = emptyCodeProjectConfig();
	const leftovers: unknown[] = [];
	let hasGit = false;
	let recognized = false;
	for (const entry of value) {
		if (!object(entry) || typeof entry.name !== "string") {
			leftovers.push(entry);
			continue;
		}
		const { name, ...row } = entry;
		const section = name.trim().toLowerCase();
		if (section === "git repository" && !hasGit) {
			hasGit = true;
			config.git = copyLegacyFields(row, gitKeys);
			const addresses: unknown[] = Array.isArray(row.address)
				? row.address
				: row.address === undefined
					? []
					: [row.address];
			const unused = addresses.filter((address) => {
				if (typeof address !== "string") return true;
				const key = /^https:\/\//i.test(address)
					? "httpsUrl"
					: /^(ssh:\/\/|[^\s@]+@[^\s:]+:)/i.test(address)
						? "sshUrl"
						: undefined;
				if (!key || config.git[key] !== undefined) return true;
				config.git[key] = address;
				return false;
			});
			delete row.address;
			if (unused.length) row.address = unused;
		} else if (section === "test environment") {
			config.environments.push({
				name,
				...copyLegacyFields(row, environmentKeys, { url: "address", username: "account" }),
			});
		} else if (section === "test server" || section === "production server") {
			const server = copyLegacyFields(row, compatibleServerKeys, {
				os: "type",
				host: "ip",
				username: "account",
				sharedFolder: "theLocalSharedFolder",
			});
			config.servers.push({
				name,
				...normalizeServer(server),
			});
		} else {
			leftovers.push(entry);
			continue;
		}
		recognized = true;
		if (Object.keys(row).length) leftovers.push({ name, ...row });
	}
	if (!recognized) throw new CodeProjectConfigError("invalid");
	return leftovers.length ? { config, unreviewed: JSON.stringify(leftovers, null, 2) } : { config };
}

export function importCodeProjectConfig(text: string): CodeProjectConfigPreview {
	const value = parseConfigJson(text);
	return Array.isArray(value) ? legacyConfig(value) : { config: validateCodeProjectConfig(value) };
}

export function previewLegacyCodeProjectConfig(text: string): CodeProjectConfigPreview {
	const trimmed = text.trim();
	try {
		const value = parseConfigJson(trimmed);
		if (Array.isArray(value)) return legacyConfig(value);
	} catch {
		// A Markdown document can also embed the legacy array in a fenced block.
	}
	const entries: unknown[] = [];
	const remaining = text.replace(/^```(?:json)?[ \t]*\r?\n([\s\S]*?)^```[ \t]*\r?$/gim, (fence, data: string) => {
		try {
			const value = parseConfigJson(data);
			if (Array.isArray(value)) {
				for (const entry of value) entries.push(entry);
				return "";
			}
		} catch {
			// Leave invalid or unrecognized fenced content in the review text.
		}
		return fence;
	});
	if (entries.length) {
		try {
			const preview = legacyConfig(entries);
			const unreviewed = [remaining.trim() ? remaining : undefined, preview.unreviewed].filter(Boolean).join("\n\n");
			return unreviewed ? { config: preview.config, unreviewed } : preview;
		} catch {
			// Preserve the whole document when no section could be recognized.
		}
	}
	return trimmed ? { config: emptyCodeProjectConfig(), unreviewed: text } : { config: emptyCodeProjectConfig() };
}

export function redactCodeProjectConfig(config: CodeProjectConfig): CodeProjectConfig {
	return {
		...config,
		environments: config.environments.map(({ password: _password, ...row }) => row),
		servers: config.servers.map(({ password: _password, ...row }) => row),
	};
}

export function renderCodeProjectConfigMarkdown(config: CodeProjectConfig): string {
	const { git, environments, servers, notes } = redactCodeProjectConfig(config);
	const sections: string[] = [];
	const jsonSection = (heading: string, entries: unknown[]) => {
		if (entries.length) sections.push(`## ${heading}\n\n\`\`\`json\n${JSON.stringify(entries, null, 2)}\n\`\`\``);
	};
	if (Object.values(git).some(Boolean)) {
		jsonSection("Git 配置", [
			{
				name: "git repository",
				address: [git.sshUrl, git.httpsUrl].filter(Boolean),
				devMergeBranch: git.devMergeBranch,
				privateBranch: git.privateBranch,
				notes: git.notes,
			},
		]);
	}
	jsonSection(
		"测试环境",
		environments
			.filter((row) => Object.values(row).some(Boolean))
			.map(({ url, ...row }) => ({ ...row, address: url })),
	);
	jsonSection(
		"测试服务器",
		servers
			.filter((row) => Object.values(row).some(Boolean))
			.map(({ os, host, ...row }) => ({
				...row,
				type: os,
				ip: host,
			})),
	);
	if (notes.trim()) sections.push(`## 其他\n\n${notes}`);
	return sections.length ? `${sections.join("\n\n")}\n` : "";
}

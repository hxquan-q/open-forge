// Copyright The Open Forge contributors.
import { createHash } from "node:crypto";
import { lstat, readFile, realpath } from "node:fs/promises";
import { isAbsolute, join, relative } from "node:path";
import { type Static, Type } from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";
import type { McpJsonObject, McpToolCallResult } from "@vetta/runtime-mcp";
import { StdioMcpClient } from "@vetta/runtime-node/mcp";
import bundleContract from "../../shared/computer-use-backend.json";
import type { ComputerBackend, ComputerBackendCommand, ComputerBackendResult } from "./contracts.js";

const BackendResultSchema = Type.Object(
	{
		ok: Type.Boolean(),
		code: Type.Optional(Type.String({ maxLength: 128 })),
		text: Type.Optional(Type.String({ maxLength: 70_000 })),
		needsYield: Type.Optional(Type.Boolean()),
		image: Type.Optional(
			Type.Object(
				{
					data: Type.String({ maxLength: 12_000_000, pattern: "^[A-Za-z0-9+/=]+$" }),
					mimeType: Type.Literal("image/png"),
				},
				{ additionalProperties: false },
			),
		),
		observationId: Type.Optional(Type.String({ minLength: 1, maxLength: 128 })),
		progress: Type.Optional(
			Type.Object(
				{
					completed: Type.Integer({ minimum: 0 }),
					total: Type.Integer({ minimum: 1 }),
				},
				{ additionalProperties: false },
			),
		),
	},
	{ additionalProperties: false },
);
const BundleSchema = Type.Object(
	{
		protocol: Type.Literal(bundleContract.protocol),
		platform: Type.Literal(bundleContract.platform),
		pythonVersion: Type.Literal(bundleContract.pythonVersion),
		fingerprint: Type.String({ pattern: "^[a-f0-9]{64}$" }),
		files: Type.Record(Type.String(), Type.String({ pattern: "^[a-f0-9]{64}$" })),
	},
	{ additionalProperties: false },
);

export async function verifyBackendResources(root: string): Promise<void> {
	let manifest: string;
	try {
		manifest = await readFile(join(root, "bundle.json"), "utf8");
	} catch (cause) {
		const missing = cause instanceof Error && "code" in cause && cause.code === "ENOENT";
		throw new Error(missing ? "backend_not_bundled" : "backend_integrity_failed", { cause });
	}
	let value: unknown;
	try {
		value = JSON.parse(manifest);
	} catch (cause) {
		throw new Error("backend_integrity_failed", { cause });
	}
	if (!Value.Check(BundleSchema, value)) throw new Error("backend_integrity_failed");
	const bundle: Static<typeof BundleSchema> = value;
	for (const required of bundleContract.requiredFiles) {
		if (!bundle.files[required]) throw new Error("backend_integrity_failed");
	}
	try {
		const actualRoot = await realpath(root);
		for (const [file, expected] of Object.entries(bundle.files)) {
			if (
				!/^(runtime|worker|licenses)\//.test(file) ||
				file.includes("\\") ||
				file.includes(":") ||
				file.split("/").some((p) => p === ".." || p === ".")
			)
				throw new Error("backend_integrity_failed");
			const path = join(root, file);
			const info = await lstat(path);
			const within = relative(actualRoot, await realpath(path));
			if (!info.isFile() || info.isSymbolicLink() || isAbsolute(within) || within.startsWith(".."))
				throw new Error("backend_integrity_failed");
			if (
				createHash("sha256")
					.update(await readFile(path))
					.digest("hex") !== expected
			)
				throw new Error("backend_integrity_failed");
		}
	} catch (error) {
		throw new Error("backend_integrity_failed", { cause: error });
	}
}

export function readBackendResult(result: McpToolCallResult): ComputerBackendResult {
	if (result.isError || result.content.length !== 1 || result.content[0]?.type !== "text")
		throw new Error("backend_protocol_failed");
	const value: unknown = JSON.parse(result.content[0].text);
	if (!Value.Check(BackendResultSchema, value)) throw new Error("backend_protocol_failed");
	return value;
}

interface BackendClient {
	initialize: StdioMcpClient["initialize"];
	callTool: StdioMcpClient["callTool"];
	close: StdioMcpClient["close"];
	getPid: StdioMcpClient["getPid"];
	isClientInitialized: StdioMcpClient["isClientInitialized"];
}

export class BundledComputerBackend implements ComputerBackend {
	private client?: BackendClient;
	private starting?: Promise<BackendClient>;
	private stopping?: Promise<void>;
	private needsStop = false;
	private unconfirmedShutdown = false;
	constructor(
		private readonly options: {
			root: string;
			cache: string;
			createClient?: () => BackendClient;
			verify?: () => Promise<void>;
		},
	) {}

	async invoke(command: ComputerBackendCommand, signal?: AbortSignal): Promise<ComputerBackendResult> {
		signal?.throwIfAborted();
		if (this.needsStop || this.stopping || this.unconfirmedShutdown) throw new Error("stop_failed");
		const client = await this.connect();
		signal?.throwIfAborted();
		if (this.needsStop || this.stopping || this.unconfirmedShutdown) throw new Error("stop_failed");
		this.needsStop = true;
		try {
			const result = readBackendResult(
				await client.callTool("computer_action", JSON.parse(JSON.stringify(command)) as McpJsonObject, { signal }),
			);
			if (result.code === "input_release_failed") throw new Error("stop_failed");
			// A completed action reply is sent only after the worker's input cleanup.
			if (result.code !== "busy") this.needsStop = false;
			return result;
		} catch (error) {
			if (signal?.aborted) await this.interrupt();
			throw error;
		}
	}

	interrupt(): Promise<void> {
		if (this.stopping) return this.stopping;
		const operation = (async () => {
			await this.starting?.catch(() => undefined);
			if (this.unconfirmedShutdown) throw new Error("stop_failed");
			if (!this.client?.isClientInitialized()) {
				if (this.needsStop) throw new Error("stop_failed");
				return;
			}
			try {
				const result = readBackendResult(
					await this.client.callTool("stop", {}, { signal: AbortSignal.timeout(5_000) }),
				);
				if (!result.ok) throw new Error(result.code ?? "backend_failed");
				this.needsStop = false;
			} catch (cause) {
				this.needsStop = true;
				throw new Error("stop_failed", { cause });
			}
		})();
		this.stopping = operation.finally(() => {
			this.stopping = undefined;
		});
		return this.stopping;
	}

	async dispose(): Promise<void> {
		if (this.starting) await this.starting.catch(() => undefined);
		const client = this.client;
		if (!client) return;
		let stopFailure: unknown;
		try {
			await this.interrupt();
		} catch (error) {
			stopFailure = error;
		}
		const pid = client.getPid();
		let closed = false;
		try {
			await client.close();
			closed = !pid || processExited(pid);
			if (!closed) throw new Error("stop_failed");
		} finally {
			this.client = undefined;
			this.unconfirmedShutdown ||=
				this.needsStop || (!closed && (pid ? !processExited(pid) : client.isClientInitialized()));
		}
		if (stopFailure) throw stopFailure;
	}

	private connect(): Promise<BackendClient> {
		if (this.starting) return this.starting;
		if (this.client?.isClientInitialized()) return Promise.resolve(this.client);
		this.client = undefined;
		const operation = (async () => {
			await (this.options.verify?.() ?? verifyBackendResources(this.options.root));
			const client =
				this.options.createClient?.() ??
				new StdioMcpClient({
					name: "computer-use",
					timeout: 30_000,
					config: {
						command: join(this.options.root, "runtime", "pythonw.exe"),
						args: [
							"-I",
							"-B",
							join(this.options.root, "worker", "server.py"),
							"--cache",
							this.options.cache,
							"--host-pid",
							String(process.pid),
						],
						cwd: this.options.cache,
					},
				});
			try {
				const initialized = await client.initialize({
					protocolVersion: "2024-11-05",
					clientInfo: { name: "vetta-computer-use", version: String(bundleContract.protocol) },
					capabilities: {},
				});
				if (
					initialized.serverInfo.name !== "vetta-computer-use" ||
					initialized.serverInfo.version !== `${bundleContract.protocol}.0.0`
				)
					throw new Error("backend_protocol_failed");
				this.client = client;
				return client;
			} catch (error) {
				await client.close();
				throw error;
			}
		})();
		this.starting = operation.finally(() => {
			this.starting = undefined;
		});
		return this.starting;
	}
}

function processExited(pid: number): boolean {
	try {
		process.kill(pid, 0);
		return false;
	} catch (error) {
		return error instanceof Error && "code" in error && error.code === "ESRCH";
	}
}

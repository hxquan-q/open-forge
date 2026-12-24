// Copyright The Open Forge contributors.
import type { CodeConfigResult } from "@preload/api-types/project";
import type { CodeProjectConfig, CodeProjectConfigPreview } from "@vetta/runtime-desktop";
import { useCallback, useEffect, useRef, useState } from "react";

type Status = "idle" | "loading" | "ready" | "saving" | "saved" | "load-error";
type ErrorCode = Extract<CodeConfigResult<never>, { kind: "error" }>["code"];
type Feedback = { action: "load" | "save" | "import" | "export"; code: ErrorCode };
type Facility = "environments" | "servers";

const empty: CodeProjectConfig = { version: 1, git: {}, environments: [], servers: [], notes: "" };

export interface AllstarProjectConfigModel {
	open: boolean;
	projectName: string;
	config: CodeProjectConfig;
	rowKeys: Record<Facility, number[]>;
	status: Status;
	busy: boolean;
	dirty: boolean;
	saved: boolean;
	pending: boolean;
	legacy: boolean;
	unreviewed?: string;
	importPreview: boolean;
	exportConfirmation: boolean;
	exported: boolean;
	feedback?: Feedback;
	openForProject: (cwd: string, projectName: string) => void;
	close: () => void;
	change: (config: CodeProjectConfig) => void;
	addRow: (facility: Facility) => void;
	removeRow: (facility: Facility, index: number) => void;
	save: () => Promise<void>;
	importFile: () => Promise<void>;
	acceptImport: () => void;
	cancelImport: () => void;
	exportFile: () => Promise<void>;
	cancelExport: () => void;
}

export function useAllstarProjectConfig(): AllstarProjectConfigModel {
	const [target, setTarget] = useState<{ cwd: string; projectName: string } | null>(null);
	const [draft, setDraft] = useState<CodeProjectConfigPreview>({ config: empty });
	const [candidate, setCandidate] = useState<CodeProjectConfigPreview>();
	const [baseline, setBaseline] = useState(empty);
	const [status, setStatus] = useState<Status>("idle");
	const [feedback, setFeedback] = useState<Feedback>();
	const [fileBusy, setFileBusy] = useState(false);
	const [saved, setSaved] = useState(false);
	const [pending, setPending] = useState(false);
	const [legacy, setLegacy] = useState(false);
	const [importAccepted, setImportAccepted] = useState(false);
	const [exportConfirmation, setExportConfirmation] = useState(false);
	const [exported, setExported] = useState(false);
	const generation = useRef(0);
	const rowSequence = useRef(0);
	const [rowKeys, setRowKeys] = useState<Record<Facility, number[]>>({ environments: [], servers: [] });
	const dirty = importAccepted || JSON.stringify(draft.config) !== JSON.stringify(baseline);
	const busy = status === "loading" || status === "saving" || fileBusy;

	const assignKeys = useCallback((config: CodeProjectConfig) => {
		setRowKeys({
			environments: config.environments.map(() => ++rowSequence.current),
			servers: config.servers.map(() => ++rowSequence.current),
		});
	}, []);

	useEffect(() => {
		if (!target) return;
		const request = ++generation.current;
		void window.vetta.project.readCodeConfig(target.cwd).then(
			(result) => {
				if (request !== generation.current) return;
				if (result.kind === "error") {
					setFeedback({ action: "load", code: result.code });
					setStatus("load-error");
					return;
				}
				const { config, unreviewed, pending, saved, legacy } = result.value;
				setDraft({ config, unreviewed });
				setBaseline(config);
				assignKeys(config);
				setPending(pending);
				setSaved(saved);
				setLegacy(legacy);
				setStatus("ready");
			},
			() => {
				if (request !== generation.current) return;
				setFeedback({ action: "load", code: "io" });
				setStatus("load-error");
			},
		);
		return () => {
			generation.current++;
		};
	}, [target, assignKeys]);

	function openForProject(cwd: string, projectName: string) {
		generation.current++;
		setStatus("loading");
		setTarget({ cwd, projectName });
		setDraft({ config: empty });
		setBaseline(empty);
		setCandidate(undefined);
		setFeedback(undefined);
		setFileBusy(false);
		setSaved(false);
		setPending(false);
		setLegacy(false);
		setImportAccepted(false);
		setExportConfirmation(false);
		setExported(false);
	}

	function close() {
		if (status === "saving" || fileBusy) return;
		generation.current++;
		setTarget(null);
		setDraft({ config: empty });
		setBaseline(empty);
		setCandidate(undefined);
		setStatus("idle");
	}

	function change(config: CodeProjectConfig) {
		setDraft({ ...draft, config });
		setStatus("ready");
		setExported(false);
	}

	async function run<T>(
		action: Feedback["action"],
		perform: () => Promise<CodeConfigResult<T>>,
		complete: (value: T) => void,
	) {
		const request = generation.current;
		setFeedback(undefined);
		try {
			const result = await perform();
			if (request !== generation.current) return;
			if (result.kind === "ok") complete(result.value);
			else {
				setFeedback({ action, code: result.code });
				if (result.code === "projection") setPending(true);
				if (action === "save") setStatus("ready");
			}
		} catch {
			if (request !== generation.current) return;
			setFeedback({ action, code: "io" });
			if (action === "save") setStatus("ready");
		} finally {
			if (request === generation.current) setFileBusy(false);
		}
	}

	async function save() {
		if (!target || busy || candidate || (!dirty && !pending && !legacy && !saved)) return;
		setStatus("saving");
		setExported(false);
		await run(
			"save",
			() => window.vetta.project.writeCodeConfig({ projectCwd: target.cwd, config: draft.config }),
			() => {
				setBaseline(draft.config);
				setImportAccepted(false);
				setSaved(true);
				setPending(false);
				setLegacy(false);
				setStatus("saved");
			},
		);
	}

	return {
		open: target !== null,
		projectName: target?.projectName ?? "",
		config: candidate?.config ?? draft.config,
		rowKeys,
		status,
		busy,
		dirty,
		saved,
		pending,
		legacy,
		unreviewed: candidate ? candidate.unreviewed : draft.unreviewed,
		importPreview: candidate !== undefined,
		exportConfirmation,
		exported,
		feedback,
		openForProject,
		close,
		change,
		save,
		addRow(facility) {
			const id = ++rowSequence.current;
			setRowKeys((keys) => ({ ...keys, [facility]: [...keys[facility], id] }));
			change({ ...draft.config, [facility]: [...draft.config[facility], {}] });
		},
		removeRow(facility, index) {
			setRowKeys((keys) => ({ ...keys, [facility]: keys[facility].filter((_, i) => i !== index) }));
			change({ ...draft.config, [facility]: draft.config[facility].filter((_, i) => i !== index) });
		},
		async importFile() {
			if (busy || candidate) return;
			setFileBusy(true);
			setExported(false);
			await run(
				"import",
				() => window.vetta.project.importCodeConfig(),
				(result) => {
					if (result) setCandidate(result);
				},
			);
		},
		acceptImport() {
			if (!candidate) return;
			setDraft(candidate);
			assignKeys(candidate.config);
			setCandidate(undefined);
			setImportAccepted(true);
			setStatus("ready");
		},
		cancelImport: () => setCandidate(undefined),
		async exportFile() {
			if (!target || busy || !saved) return;
			if ((dirty || pending) && !exportConfirmation) {
				setExportConfirmation(true);
				return;
			}
			setExportConfirmation(false);
			setExported(false);
			setFileBusy(true);
			await run("export", () => window.vetta.project.exportCodeConfig(target.cwd), setExported);
		},
		cancelExport: () => setExportConfirmation(false),
	};
}

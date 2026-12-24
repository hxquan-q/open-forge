// Copyright The Open Forge contributors.
import { Button } from "@shared/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@shared/components/ui/dialog";
import { Input } from "@shared/components/ui/input";
import { Textarea } from "@shared/components/ui/textarea";
import { useId } from "react";
import type { AllstarProjectConfigLabels } from "../hooks/useAllstarDevHomePageModel";
import type { AllstarProjectConfigModel } from "../hooks/useAllstarProjectConfig";

const gitFields = ["sshUrl", "httpsUrl", "devMergeBranch", "privateBranch", "notes"] as const;
const environmentFields = ["name", "url", "username", "password", "notes"] as const;
const serverFields = ["name", "os", "host", "username", "password", "notes"] as const;

function ConfigFields<K extends keyof AllstarProjectConfigLabels>({ fields, labels, row, onChange }: {
	fields: readonly K[];
	labels: AllstarProjectConfigLabels;
	row: Partial<Record<K, string>>;
	onChange: (row: Partial<Record<K, string>>) => void;
}): JSX.Element {
	return <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,220px),1fr))] gap-2.5">
		{fields.map((key) => key === "notes" ? <label key={key} className="col-span-full grid gap-1 text-xs font-medium">
			{labels.sectionNotes}
			<Textarea value={row[key] ?? ""} onChange={(event) => onChange({ ...row, [key]: event.currentTarget.value })} />
		</label> : <label key={key} className="grid gap-1 text-xs font-medium">
			{labels[key]}
			<Input type={key === "password" ? "password" : "text"} autoComplete={key === "password" ? "new-password" : "off"}
				value={row[key] ?? ""} onChange={(event) => onChange({ ...row, [key]: event.currentTarget.value })} />
		</label>)}
	</div>;
}

function ConfigRows<K extends keyof AllstarProjectConfigLabels>({ title, addLabel, fields, labels, rows, keys, add, remove, change }: {
	title: string;
	addLabel: string;
	fields: readonly K[];
	labels: AllstarProjectConfigLabels;
	rows: readonly Partial<Record<K, string>>[];
	keys: readonly number[];
	add: () => void;
	remove: (index: number) => void;
	change: (index: number, row: Partial<Record<K, string>>) => void;
}): JSX.Element {
	return <section className="grid gap-3 border-t border-border/60 pt-4">
		<div className="flex flex-wrap items-center justify-between gap-2.5">
			<h3 className="text-sm font-medium">{title}</h3>
			<Button variant="outline" size="sm" onClick={add}>{addLabel}</Button>
		</div>
		{rows.map((row, index) => <fieldset key={keys[index] ?? index} className="grid min-w-0 gap-2.5 rounded-lg border border-border/60 p-3">
			<legend className="px-2 text-xs text-muted-foreground">{title} · {index + 1}</legend>
			<ConfigFields fields={fields} labels={labels} row={row} onChange={(value) => change(index, value)} />
			<Button className="justify-self-end" variant="ghost" size="sm" onClick={() => remove(index)}>{labels.removeRow}</Button>
		</fieldset>)}
	</section>;
}

function errorText(feedback: NonNullable<AllstarProjectConfigModel["feedback"]>, labels: AllstarProjectConfigLabels): string {
	if (feedback.code === "version") return labels.version;
	if (feedback.code === "unsaved") return labels.exportUnavailable;
	if (feedback.action === "load") return labels.loadFailed;
	if (feedback.action === "save") return labels.saveFailed;
	if (feedback.action === "export") return labels.exportFailed;
	return feedback.code === "invalid" ? labels.invalid : labels.importFailed;
}

export function AllstarProjectConfigDialog({ configuration, labels }: {
	configuration: AllstarProjectConfigModel;
	labels: AllstarProjectConfigLabels;
}): JSX.Element {
	const gitHeadingId = useId();
	const { config, busy, status, importPreview, exportConfirmation, pending, legacy, dirty, saved, feedback } = configuration;
	const loaded = status !== "loading" && status !== "load-error";
	return (
		<Dialog open={configuration.open} onOpenChange={(open) => !open && configuration.close()}>
			<DialogContent className="flex max-h-[calc(100dvh-2rem)] max-w-[min(760px,calc(100%-2rem))] flex-col overflow-hidden">
				<DialogHeader>
					<DialogTitle>{labels.title}</DialogTitle>
					<DialogDescription>{configuration.projectName} · {labels.description}</DialogDescription>
				</DialogHeader>
				{importPreview && <p role="status" className="text-sm">{labels.importPreview}</p>}
				<div className="min-h-0 overflow-y-auto pr-2.5">
					{status === "loading" && <p role="status" className="text-sm text-muted-foreground">{labels.loading}</p>}
					{loaded && <>
						<p className="mb-4 text-xs text-muted-foreground">{labels.privacyWarning}</p>
						{legacy && <p role="status" className="mb-3 text-sm">{labels.legacy}</p>}
						{configuration.unreviewed && <details className="mb-4 rounded-lg border border-border/60 p-3">
							<summary className="text-sm font-medium">{labels.unreviewed}</summary>
							<p className="mt-2 text-xs text-muted-foreground">{labels.unreviewedHint}</p>
							<pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap break-words text-xs">{configuration.unreviewed}</pre>
						</details>}
						<fieldset disabled={busy || importPreview || exportConfirmation} className="grid min-w-0 gap-4">
							<section aria-labelledby={gitHeadingId} className="grid gap-2.5">
								<h3 id={gitHeadingId} className="text-sm font-medium">{labels.git}</h3>
								<ConfigFields fields={gitFields} labels={labels} row={config.git} onChange={(git) => configuration.change({ ...config, git })} />
							</section>
							<ConfigRows title={labels.environments} addLabel={labels.addEnvironment} fields={environmentFields} labels={labels}
								rows={config.environments} keys={importPreview ? [] : configuration.rowKeys.environments}
								add={() => configuration.addRow("environments")} remove={(index) => configuration.removeRow("environments", index)}
								change={(index, row) => configuration.change({ ...config, environments: config.environments.map((item, i) => i === index ? row : item) })} />
							<ConfigRows title={labels.servers} addLabel={labels.addServer} fields={serverFields} labels={labels}
								rows={config.servers} keys={importPreview ? [] : configuration.rowKeys.servers}
								add={() => configuration.addRow("servers")} remove={(index) => configuration.removeRow("servers", index)}
								change={(index, row) => configuration.change({ ...config, servers: config.servers.map((item, i) => i === index ? row : item) })} />
							<label className="grid gap-2.5 border-t border-border/60 pt-4 text-sm font-medium">
								{labels.notes}
								<Textarea aria-describedby="allstar-config-notes-hint" value={config.notes} onChange={(event) => configuration.change({ ...config, notes: event.currentTarget.value })} />
							</label>
							<p id="allstar-config-notes-hint" className="text-xs text-muted-foreground">{labels.notesHint}</p>
						</fieldset>
					</>}
				</div>
				{pending && <p role="alert" className="text-sm text-destructive">{labels.pending}</p>}
				{feedback && feedback.code !== "projection" && <p role="alert" className="text-sm text-destructive">{errorText(feedback, labels)}</p>}
				{status === "saved" && <p role="status" className="text-sm text-muted-foreground">{labels.saved}</p>}
				{configuration.exported && <p role="status" className="text-sm text-muted-foreground">{labels.exported}</p>}
				{exportConfirmation && <p role="status" className="text-sm">{labels.exportConfirmation}</p>}
				<DialogFooter className="flex-wrap">
					{importPreview ? <>
						<Button variant="outline" onClick={configuration.cancelImport}>{labels.cancelImport}</Button>
						<Button variant="primary" onClick={configuration.acceptImport}>{labels.acceptImport}</Button>
					</> : exportConfirmation ? <>
						<Button variant="outline" onClick={configuration.cancelExport}>{labels.cancel}</Button>
						<Button variant="primary" onClick={() => void configuration.exportFile()}>{labels.exportSaved}</Button>
					</> : <>
						<Button variant="outline" disabled={busy || !loaded} onClick={() => void configuration.importFile()}>{labels.importFile}</Button>
						<Button variant="outline" disabled={busy || !saved} title={saved ? undefined : labels.exportUnavailable} onClick={() => void configuration.exportFile()}>{labels.exportFile}</Button>
						<Button variant="outline" disabled={busy && status !== "loading"} onClick={configuration.close}>{labels.cancel}</Button>
						<Button variant="primary" disabled={busy || !loaded || (!dirty && !legacy && !pending && !saved)} onClick={() => void configuration.save()}>
							{status === "saving" ? labels.saving : !dirty && saved && !pending ? labels.regenerate : labels.save}
						</Button>
					</>}
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}

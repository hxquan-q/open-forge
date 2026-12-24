// Modified by The Open Forge contributors.
import { MarkdownHostProvider } from "./host";
import type { MarkdownHost } from "./host";
import { MarkdownImage } from "./MarkdownImage";
import { createContext, memo, useCallback, useContext, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { JSX, ReactElement } from "react";
import ReactMarkdown from "react-markdown";
import type { Components, Options } from "react-markdown";
import remarkGfm from "remark-gfm";
import { BuiltinCodeBlock, Formula } from "./builtin-renderers";
import { richRemarkPlugins } from "./rich-syntax";
import { remarkPreserveSoftLineBreaks } from "./soft-line-breaks";
import { SvgPreview } from "./SvgPreview";
import { defaultRichContentLabels } from "./rich-labels";
import type { MarkdownLabels } from "./rich-labels";
export type { MarkdownLabels } from "./rich-labels";
import {
	MarkdownTable,
	MarkdownTableBody,
	MarkdownTableCell,
	MarkdownTableHead,
	MarkdownTableHeaderCell,
	MarkdownTableRow,
} from "../shared/MarkdownTable";
import { SkillTypeIcon } from "../skills/skill-icon";
import { InlineTokenChip } from "./InlineTokenChip";
import { WebsiteIcon } from "./WebsiteIcon";
import { useRenderSnapshot } from "./use-render-snapshot";
import { chatUrlTransform, classifyMarkdownLink, normalizeLocalFileLinksInMarkdown } from "./markdown-link";
import { useStreamingDisplayText, rehypeStreamingChunks } from "./streaming";
import {
	INLINE_TOKEN_TAG,
	rehypeInlineTokens,
	remarkInlineTokenAnnotations,
	projectAnnotationsToNormalizedMarkdown,
} from "./inline-tokens";
import type { InlineTokenSupport } from "./inline-tokens";
import type { HastElement } from "./nodes";
import { useMarkdownDefinition } from "./definition";
import type { MarkdownDefinition } from "./definition";
import { createStableMarkdownScanner } from "./stable-blocks";
import { detectGrowingTable, TailTableDocument } from "./tail-table";
import { detectGrowingFence, TailFenceDocument } from "./tail-fence";
import { detectGrowingList, TailListDocument } from "./tail-list";
import type { TableRowCache } from "./tail-table";
import type { StableMarkdownScanner } from "./stable-blocks";

/** 文件 / 链接 badge 的公共样式：半透明主题色底 + 主题色描边与文字。 */
const LINK_BADGE_CLASS =
	"inline-flex max-w-full items-center gap-1 rounded-md border border-primary/25 bg-primary/10 px-1.5 py-px align-middle text-[13px] font-medium text-primary no-underline transition-colors hover:bg-primary/20";

const remarkPlugins = [remarkGfm, ...richRemarkPlugins];

const MarkdownCodeLiveContext = createContext(false);

/** 稳定空列表：无已提交块时避免每次渲染新数组打断 memo。 */
const EMPTY_COMMITTED: readonly string[] = [];

function cn(...parts: Array<string | false | null | undefined>): string {
	return parts.filter(Boolean).join(" ");
}

export interface MarkdownContentProps {
	host?: MarkdownHost;
	definition?: MarkdownDefinition;
	text: string;
	isStreamingTail?: boolean;
	className?: string;
	theme: "light" | "dark";
	labels: MarkdownLabels;
	getFileIconClass: (fileName: string) => string;
	onOpenFile: (path: string) => void;
	onOpenUrl: (url: string) => void;
	/** 传入即启用行内 token 渲染；仅用户消息需要，助手 markdown 不受影响。 */
	inlineTokens?: InlineTokenSupport;
	/** 把单个换行保留为可见换行（用户气泡正文）；默认关闭，不影响助手 markdown。 */
	preserveSoftLineBreaks?: boolean;
}

/** 绝对路径形式的链接文字（POSIX、Windows 盘符、UNC、~/）。相对路径保留原样，用于同名文件的区分。 */
const ABSOLUTE_PATH_LABEL = /^(?:\/|[A-Za-z]:[\\/]|\\\\|~\/)/;

/** 尾块快照的自适应节奏：一次解析的成本按占空比折算目标间隔（解析耗时 × 10，
 * 即解析开销不超过快照节奏的 ~10%），高于基础节奏时立即放慢，变便宜后逐步恢复。
 * 只作用于仍在增长的尾块；小尾块仅当单次解析超过一帧预算（16ms）时才退避。 */
const TAIL_PARSE_DUTY_DIVISOR = 10;
const TAIL_FRAME_BUDGET_MS = 16;
const TAIL_MAX_INTERVAL_MS = 800;

export function nextTailInterval(baseInterval: number, previousInterval: number, parseDurationMs: number): number {
	// 小尾块（无基础节流）只有解析超过一帧预算才自适应放慢：小而便宜的尾块保持
	// 逐 tick 更新，小而昂贵的尾块（如稠密构造）按占空比退避。
	if (baseInterval <= 0 && parseDurationMs <= TAIL_FRAME_BUDGET_MS) return 0;
	const target = Math.min(
		TAIL_MAX_INTERVAL_MS,
		Math.max(baseInterval, Math.round(parseDurationMs * TAIL_PARSE_DUTY_DIVISOR)),
	);
	if (target > previousInterval) return target;
	// 解析目标间隔不到当前一半时逐步恢复，避免抖动。
	if (parseDurationMs * TAIL_PARSE_DUTY_DIVISOR * 2 <= previousInterval) {
		return Math.max(target, Math.round(previousInterval / 2));
	}
	return previousInterval;
}

function basename(path: string): string {
	const normalized = path.replace(/[\\/]+$/, "");
	const idx = Math.max(normalized.lastIndexOf("/"), normalized.lastIndexOf("\\"));
	return idx === -1 ? normalized : normalized.slice(idx + 1);
}

interface MarkdownDocumentProps {
	animateChunks: boolean;
	components: Components;
	definition: MarkdownDefinition;
	inlineTokens?: InlineTokenSupport;
	live: boolean;
	onRenderDuration?: (durationMs: number) => void;
	preserveSoftLineBreaks?: boolean;
	text: string;
}

/**
 * 一块已经冻结或仍在增长的 markdown。独立 memo：流式时只有 tail 的 `text` 变，
 * 已提交块不会跟着整篇重跑 remark；流式结束后分块结构保持不变，已提交块不会重挂。
 */
const MarkdownDocument = memo(function MarkdownDocument({
	animateChunks,
	components,
	definition,
	inlineTokens,
	live,
	onRenderDuration,
	preserveSoftLineBreaks = false,
	text,
}: MarkdownDocumentProps): JSX.Element {
	const hasStructuredAnnotations = inlineTokens?.annotations !== undefined;
	const rehypePlugins = useMemo(() => {
		const plugins: NonNullable<Options["rehypePlugins"]> = [...(definition.rehypePlugins ?? [])];
		if (animateChunks) plugins.push(rehypeStreamingChunks);
		if (inlineTokens && !hasStructuredAnnotations) plugins.push(() => rehypeInlineTokens(inlineTokens.parse));
		return plugins.length > 0 ? plugins : undefined;
	}, [animateChunks, hasStructuredAnnotations, inlineTokens, definition]);
	const markdownSource = useMemo(() => normalizeLocalFileLinksInMarkdown(text), [text]);
	const normalizedAnnotations = useMemo(
		() =>
			inlineTokens?.annotations
				? projectAnnotationsToNormalizedMarkdown(text, markdownSource, inlineTokens.annotations)
				: undefined,
		[text, inlineTokens?.annotations, markdownSource],
	);
	const activeRemarkPlugins = useMemo(() => {
		const plugins = [
			...remarkPlugins,
			...(definition.remarkPlugins ?? []),
			...(normalizedAnnotations?.length ? [() => remarkInlineTokenAnnotations(normalizedAnnotations)] : []),
		];
		// 放在行内 token 注解之后：注解按原始 offset 切分文本节点，先拆换行会破坏偏移。
		if (preserveSoftLineBreaks) plugins.push(remarkPreserveSoftLineBreaks);
		return plugins;
	}, [normalizedAnnotations, definition, preserveSoftLineBreaks]);
	const resolvedComponents = useMemo(
		() => ({ ...components, ...definition.components, ...definition.elements }),
		[components, definition],
	);
	// react-markdown 的同步 Markdown 是无 hook 的纯函数（v10），直接调用而非作为子组件
	// 排队：解析成本（processor 构建、解析、hast→元素转换）可在渲染期精确测量，自适应
	// 快照节奏不会把同帧其他组件的渲染耗时误计入尾块解析（忙碌页面过度节流）。交错
	// A/B 基准对照确认与子组件渲染等价（见 ADR/会话记录）。测量在提交后上报。
	const parseStartRef = useRef(0);
	parseStartRef.current = performance.now();
	const markdown = ReactMarkdown({
		remarkPlugins: activeRemarkPlugins,
		rehypePlugins: rehypePlugins,
		components: resolvedComponents,
		urlTransform: chatUrlTransform,
		children: markdownSource,
	});
	const parseDurationRef = useRef(0);
	parseDurationRef.current = performance.now() - parseStartRef.current;
	useLayoutEffect(() => {
		onRenderDuration?.(parseDurationRef.current);
	}, [onRenderDuration, markdownSource]);
	return <MarkdownCodeLiveContext.Provider value={live}>{markdown}</MarkdownCodeLiveContext.Provider>;
});

/** 已冻结块的整体再包一层 memo：reveal tick 触发的重渲染里，只要块数组引用不变
 * （见下方 append-only 复用），整棵已提交子树直接 bail，不重建 memo 子元素。 */
const CommittedDocuments = memo(function CommittedDocuments({
	blocks,
	components,
	definition,
	preserveSoftLineBreaks,
}: {
	blocks: readonly string[];
	components: Components;
	definition: MarkdownDefinition;
	preserveSoftLineBreaks?: boolean;
}): JSX.Element {
	return (
		<>
			{blocks.map((block, index) => (
				<MarkdownDocument
					key={`committed-${index}`}
					animateChunks={false}
					components={components}
					definition={definition}
					live={false}
					preserveSoftLineBreaks={preserveSoftLineBreaks}
					text={block}
				/>
			))}
		</>
	);
});

/**
 * Memo'd markdown renderer for chat text blocks. Host injects file/url handlers and theme.
 *
 * `components` 映射的函数引用必须在 streaming 期间保持稳定：React 把 components.p 等
 * 当成元素类型；引用一变就会整树 remount，`.streaming-chunk` 的 CSS 入场动画对已有
 * 文本整段重播，表现为 text block 高频闪烁。labels / 回调通过 ref 读取，不进 deps。
 */
export const MarkdownContent = memo(function MarkdownContent({
	text,
	isStreamingTail = false,
	className,
	theme,
	labels,
	getFileIconClass,
	onOpenFile,
	onOpenUrl,
	inlineTokens,
	preserveSoftLineBreaks = false,
	definition: definitionOverride,
	host,
}: MarkdownContentProps): JSX.Element {
	const inheritedDefinition = useMarkdownDefinition();
	const definition = definitionOverride ?? inheritedDefinition;
	const definitionRef = useRef(definition);
	definitionRef.current = definition;
	const { displayText, animateChunks } = useStreamingDisplayText(text, isStreamingTail);
	const chunkedRef = useRef(false);
	if (animateChunks) chunkedRef.current = true;
	const frozenBlocksRef = useRef(false);
	if (isStreamingTail && !inlineTokens) frozenBlocksRef.current = true;
	const splitDocuments = frozenBlocksRef.current && !inlineTokens;
	// 增量扫描器：reveal tick 只扫描新增行；displayText（匀速放出）与 renderText
	// （节流快照）是两条单调追加流，各用一个扫描器实例。
	const displayScannerRef = useRef<StableMarkdownScanner | null>(null);
	if (displayScannerRef.current === null) displayScannerRef.current = createStableMarkdownScanner();
	const renderScannerRef = useRef<StableMarkdownScanner | null>(null);
	const candidateSplit = useMemo(
		() => splitDocuments ? displayScannerRef.current?.scan(displayText) ?? null : null,
		[displayText, splitDocuments],
	);
	// Keep small replies responsive; bound full parsing of long tails without splitting
	// paragraphs/lists/reference definitions into semantically different documents.
	const tailLength = (candidateSplit?.tail ?? displayText).length;
	const baseRenderInterval = tailLength >= 50000 ? 400 : tailLength >= 12000 ? 200 : 0;
	const [tailInterval, setTailInterval] = useState(baseRenderInterval);
	const reportTailParseDuration = useCallback(
		(parseDurationMs: number) => {
			setTailInterval((current) =>
				nextTailInterval(baseRenderInterval, Math.max(current, baseRenderInterval), parseDurationMs),
			);
		},
		[baseRenderInterval],
	);
	const renderInterval = Math.min(TAIL_MAX_INTERVAL_MS, Math.max(baseRenderInterval, tailInterval));
	const previousText = useRef(displayText);
	const replaced = !displayText.startsWith(previousText.current);
	previousText.current = displayText;
	const renderText = useRenderSnapshot(displayText, true, isStreamingTail && renderInterval > 0 && !replaced, renderInterval);

	const labelsRef = useRef(labels);
	const getFileIconClassRef = useRef(getFileIconClass);
	const onOpenFileRef = useRef(onOpenFile);
	const onOpenUrlRef = useRef(onOpenUrl);
	const inlineTokensRef = useRef(inlineTokens);
	labelsRef.current = labels;
	getFileIconClassRef.current = getFileIconClass;
	onOpenFileRef.current = onOpenFile;
	onOpenUrlRef.current = onOpenUrl;
	inlineTokensRef.current = inlineTokens;

	const components = useMemo<Components>(
		() => ({
			h1: ({ children }) => (
				<h1 className="mb-3 mt-4 text-[20px] font-bold leading-tight text-foreground">{children}</h1>
			),
			h2: ({ children }) => (
				<h2 className="mb-2 mt-3.5 text-[17px] font-bold leading-tight text-foreground">{children}</h2>
			),
			h3: ({ children }) => (
				<h3 className="mb-2 mt-3 text-[15px] font-semibold leading-tight text-foreground">{children}</h3>
			),
			h4: ({ children }) => <h4 className="mb-1.5 mt-2.5 text-[14px] font-semibold text-foreground">{children}</h4>,
			p: ({ children }) => <p className="my-1.5 text-[14px] leading-[1.6] text-foreground">{children}</p>,
			ul: ({ children }) => (
				<ul className="md-bullet-list my-1.5 text-[14px] leading-[1.6] text-foreground">{children}</ul>
			),
			ol: ({ children }) => (
				<ol className="my-1.5 ml-4 list-decimal space-y-0.5 text-[14px] leading-[1.6] text-foreground marker:text-primary">
					{children}
				</ol>
			),
			li: ({ children }) => <li>{children}</li>,
			img: ({ src, alt, title }) => <MarkdownImage src={src} alt={alt} title={title} labels={labelsRef.current} />,
			code: function MarkdownCode({ className: codeClassName, children }) {
				const live = useContext(MarkdownCodeLiveContext);
				const raw = String(children);
				if (codeClassName?.includes("math-inline") || codeClassName?.includes("math-display")) {
					return <Formula source={raw.replace(/\n$/, "")} display={codeClassName.includes("math-display")} live={live} labels={labelsRef.current} />;
				}
				const isBlock = (codeClassName?.startsWith("language-") ?? false) || raw.includes("\n");
				if (isBlock) {
					const lang = codeClassName?.replace("language-", "") ?? "";
					const code = raw.replace(/\n$/, "");
					const CodeBlock = definitionRef.current.codeBlock ?? BuiltinCodeBlock;
					return <CodeBlock lang={lang} code={code} theme={theme} labels={labelsRef.current} live={live} />;
				}
				return <code className="rounded bg-muted px-1 py-0.5 text-[13px] text-foreground">{children}</code>;
			},
			pre: ({ children }) => <>{children}</>,
			blockquote: ({ children }) => (
				<blockquote className="my-2 border-l-2 border-primary/10 pl-3 text-[14px] italic text-muted-foreground">
					{children}
				</blockquote>
			),
			table: ({ children }) => <MarkdownTable>{children}</MarkdownTable>,
			thead: ({ children }) => <MarkdownTableHead>{children}</MarkdownTableHead>,
			tbody: ({ children }) => <MarkdownTableBody>{children}</MarkdownTableBody>,
			tr: ({ children }) => <MarkdownTableRow>{children}</MarkdownTableRow>,
			// style 透传：remark-gfm 把 GFM 的列对齐（`|---:|`）写在这里。
			th: ({ children, style }) => <MarkdownTableHeaderCell style={style}>{children}</MarkdownTableHeaderCell>,
			td: ({ children, style }) => <MarkdownTableCell style={style}>{children}</MarkdownTableCell>,
			hr: () => <hr className="my-3 border-border" />,
			a: ({ href, children }) => {
				const kind = classifyMarkdownLink(href);
				if (kind.type === "file") {
					const fileName = basename(kind.path);
					// 模型偶尔把整条绝对路径写成 label，徽标里只留文件名，完整路径仍在 title 里。
					const label =
						typeof children === "string" && ABSOLUTE_PATH_LABEL.test(children.trim()) ? basename(children.trim()) : children;
					return (
						<button
							type="button"
							title={kind.path}
							className={cn(LINK_BADGE_CLASS, "cursor-pointer")}
							onClick={() => onOpenFileRef.current(kind.path)}
						>
							<span className={cn(getFileIconClassRef.current(fileName), "h-3.5 w-3.5 shrink-0")} />
							<span className="truncate">{label}</span>
						</button>
					);
				}
				if (kind.type === "url") {
					return (
						<a
							href={kind.url}
							title={kind.url}
							className={LINK_BADGE_CLASS}
							onClick={(e) => {
								e.preventDefault();
								onOpenUrlRef.current(kind.url);
							}}
						>
							<WebsiteIcon href={kind.url} />
							<span className="truncate">{children}</span>
						</a>
					);
				}
				// mailto / fragment / unknown: never target=_blank — that opens the OS browser
				// for misclassified local paths. Keep visible but non-navigating.
				return (
					<span className="text-chart-2 underline decoration-chart-2/30" title={kind.href || undefined}>
						{children}
					</span>
				);
			},
			strong: ({ children }) => <strong className="font-semibold text-foreground">{children}</strong>,
			"vetta-svg": ({ node }: { node?: HastElement }) => {
				const source = node?.properties?.source;
				const rich = labelsRef.current.rich ?? defaultRichContentLabels;
				return typeof source === "string" ? <SvgPreview source={source} label={rich.svg} failed={rich.failed} live /> : null;
			},
			em: ({ children }) => <em className="italic">{children}</em>,
			// 行内 token：与输入框里的胶囊同款（半透明主题色底 + 描边，align-middle 对齐正文）。
			[INLINE_TOKEN_TAG]: ({ node }: { node?: HastElement }) => {
				const properties = node?.properties ?? {};
				const kind = String(properties["data-token-kind"] ?? "");
				const value = String(properties["data-token-value"] ?? "");
				if (!kind || !value) return null;
				if (kind === "image") {
					return (
						<InlineTokenChip
							icon="icon-[solar--gallery-linear]"
							label={inlineTokensRef.current?.getImageLabel(value) ?? basename(value)}
							title={basename(value)}
						/>
					);
				}
				if (kind === "skill" || kind === "scene") {
					const ability =
						kind === "scene"
							? inlineTokensRef.current?.getScene?.(value)
							: inlineTokensRef.current?.getSkill?.(value);
					return (
						<InlineTokenChip
							iconNode={<SkillTypeIcon type={kind} icon={ability?.icon} className="h-3 w-3" />}
							label={ability?.label ?? value}
							title={value}
						/>
					);
				}
				if (kind === "connector") {
					const connector = inlineTokensRef.current?.getConnector?.(value);
					return (
						<InlineTokenChip
							icon="icon-[solar--plug-circle-linear]"
							iconUrl={connector?.iconUrl}
							label={connector?.label ?? value}
							title={value}
						/>
					);
				}
				if (kind === "member") {
					const member = inlineTokensRef.current?.getMember?.(value);
					const handle = String(properties["data-token-handle"] ?? value);
					if (!member) return <>{`@${handle}`}</>;
					return (
						<InlineTokenChip
							iconNode={
								member.avatar ? (
									<img
										src={member.avatar}
										alt=""
										draggable={false}
										className="h-3 w-3 rounded-full object-cover"
									/>
								) : undefined
							}
							label={`@${member.label || handle}`}
							title={member.meta ? `${member.label || handle} · ${member.meta}` : handle}
							tone="member"
						/>
					);
				}
				const isDirectory = properties["data-token-directory"] === "true";
				const fileName = basename(value);
				return (
					<InlineTokenChip
						asButton
						icon={isDirectory ? "icon-[solar--folder-linear]" : getFileIconClassRef.current(fileName)}
						label={fileName}
						title={value}
						onClick={() => onOpenFileRef.current(value)}
					/>
				);
			},
		}),
		// theme 进 deps：代码块高亮主题变化时需要换组件树。其余 host 注入值走 ref。
		[theme],
	);

	// 分段 span 一旦挂上就保留到实例卸载：结束时若把 rehype 插件撤掉，整个尾块会重建 DOM，
	// 表现为回复结尾「卡一下」。「最新短语略暗」只挂在包裹类上，撤掉包裹类就恢复全亮，DOM 不动。
	// 切块一旦启用就保持到实例卸载：流式结束时 `animateChunks` 要等 settle 才关，若此刻把
	// 已冻结块并回单一文档，已上屏的节点会整段重挂并再包成 `.streaming-chunk` 重放淡入。
	// 稳定块只按已闭合的顶层围栏切分，分块与整篇渲染结果一致，因此结束后不需要再合并。
	const split = useMemo(
		() =>
			renderText === displayText
				? candidateSplit
				: splitDocuments
					? (renderScannerRef.current ??= createStableMarkdownScanner()).scan(renderText)
					: null,
		[renderText, displayText, candidateSplit, splitDocuments],
	);
	// 扫描器在无新增提交时返回同一数组引用，CommittedDocuments 的 memo 由此在
	// reveal tick 间整体跳过已冻结子树；空列表也用稳定引用。
	const committed = split?.committed ?? EMPTY_COMMITTED;
	const tail = split ? split.tail : renderText;
	const showTail = !split || tail.length > 0 || committed.length === 0;

	// 增长表格快路径：整段尾块就是一张大表时，只解析表头与变化行，稳定行复用缓存
	// 元素（详见 tail-table.tsx；迷你文本按行归一化，含链接的表格同样适用）。
	// 小表格、行内 token 或混合结构走常规路径。
	const tableRowCacheRef = useRef<TableRowCache>(new Map());
	const tablePrependCacheRef = useRef<Map<string, ReactElement>>(new Map());
	const tablePromotedRef = useRef(0);
	const tableHeaderRef = useRef<string | null>(null);
	const growingTableShape = useMemo(() => {
		if (!showTail || !isStreamingTail || inlineTokens) return null;
		const shape = detectGrowingTable(tail);
		if (!shape) return null;
		if (tableHeaderRef.current !== shape.headerBlock) {
				// 新表格（或表格重写）：清空行缓存与推进状态重新积累。
			tableHeaderRef.current = shape.headerBlock;
			tableRowCacheRef.current.clear();
			tablePrependCacheRef.current.clear();
			tablePromotedRef.current = 0;
		}
		// 渲染前校验稳定行缓存完备性。单表内缺失结构性不应发生；唯一情形是相同
		// 表头的新表（headerBlock 相同不触发重置，promotedRef 携带旧行数）——此时
		// 清空重积，让下一快照以 promoted=0 重新进入快路径，而不是永远卡在常规路径。
		const promoted = Math.min(tablePromotedRef.current, shape.rowLines.length);
		for (let index = 0; index < promoted; index += 1) {
			if (!tableRowCacheRef.current.has(shape.rowLines[index])) {
				tableRowCacheRef.current.clear();
				tablePrependCacheRef.current.clear();
				tablePromotedRef.current = 0;
				return null;
			}
		}
		return shape;
	}, [tail, showTail, isStreamingTail, inlineTokens]);
	// 未闭合围栏直渲染：尾块是单一未闭合顶层围栏时，解析结果确定（代码块组件 +
	// 围栏内容），无需 markdown 解析。小围栏或含闭合/CRLF 的尾块走常规路径。
	const growingFenceShape = useMemo(
		() => (showTail && isStreamingTail && !inlineTokens && !growingTableShape ? detectGrowingFence(tail) : null),
		[tail, showTail, isStreamingTail, inlineTokens, growingTableShape],
	);
	const listItemCacheRef = useRef<Map<string, ReactElement>>(new Map());
	const listPrependCacheRef = useRef<Map<string, ReactElement>>(new Map());
	const listPromotedRef = useRef(0);
	const listFirstLineRef = useRef<string | null>(null);
	const growingListShape = useMemo(() => {
		if (!showTail || !isStreamingTail || inlineTokens || growingTableShape || growingFenceShape) return null;
		const shape = detectGrowingList(tail);
		if (!shape) return null;
		if (listFirstLineRef.current !== shape.firstItemLine) {
			listFirstLineRef.current = shape.firstItemLine;
			listItemCacheRef.current.clear();
			listPrependCacheRef.current.clear();
			listPromotedRef.current = 0;
		}
		const promoted = Math.min(listPromotedRef.current, shape.itemLines.length - 1);
		for (let index = 1; index <= promoted; index += 1) {
			if (!listItemCacheRef.current.has(shape.itemLines[index])) {
				listItemCacheRef.current.clear();
				listPrependCacheRef.current.clear();
				listPromotedRef.current = 0;
				return null;
			}
		}
		return shape;
	}, [tail, showTail, isStreamingTail, inlineTokens, growingTableShape, growingFenceShape]);

	return (
		<MarkdownHostProvider host={host}><div className={cn("markdown-body break-words", animateChunks && "markdown-streaming-tail", className)}>
			<CommittedDocuments
				blocks={committed}
				components={components}
				definition={definition}
				preserveSoftLineBreaks={preserveSoftLineBreaks}
			/>
			{showTail && growingListShape ? (
				<MarkdownCodeLiveContext.Provider key="tail-list" value={isStreamingTail}>
					<TailListDocument
						animateChunks={chunkedRef.current}
						components={components}
						definition={definition}
						itemCache={listItemCacheRef.current}
						onRenderDuration={isStreamingTail ? reportTailParseDuration : undefined}
						prependCache={listPrependCacheRef.current}
						promotedRef={listPromotedRef}
						shape={growingListShape}
						text={tail}
					/>
				</MarkdownCodeLiveContext.Provider>
			) : showTail && growingFenceShape ? (
				<MarkdownCodeLiveContext.Provider key="tail-fence" value={isStreamingTail}>
					<TailFenceDocument
						content={growingFenceShape.content}
						definition={definition}
						lang={growingFenceShape.lang}
						labelsRef={labelsRef}
						live={isStreamingTail}
						onRenderDuration={isStreamingTail ? reportTailParseDuration : undefined}
						theme={theme}
					/>
				</MarkdownCodeLiveContext.Provider>
			) : showTail && growingTableShape ? (
				<MarkdownCodeLiveContext.Provider key="tail-table" value={isStreamingTail}>
					<TailTableDocument
						animateChunks={chunkedRef.current}
						components={components}
						definition={definition}
						onRenderDuration={isStreamingTail ? reportTailParseDuration : undefined}
						prependCache={tablePrependCacheRef.current}
						promotedRef={tablePromotedRef}
						rowCache={tableRowCacheRef.current}
						shape={growingTableShape}
						text={tail}
					/>
				</MarkdownCodeLiveContext.Provider>
			) : showTail ? (
				<MarkdownDocument
					key="tail"
					animateChunks={chunkedRef.current}
					components={components}
					definition={definition}
					inlineTokens={inlineTokens}
					live={isStreamingTail}
					onRenderDuration={isStreamingTail ? reportTailParseDuration : undefined}
					preserveSoftLineBreaks={preserveSoftLineBreaks}
					text={tail}
				/>
			) : null}
		</div></MarkdownHostProvider>
	);
});

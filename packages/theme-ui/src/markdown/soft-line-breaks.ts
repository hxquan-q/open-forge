// Copyright The Open Forge contributors.
/**
 * 用户气泡正文的换行保真。
 *
 * CommonMark 把段落里的单个换行（soft break）视为可折叠空白，浏览器默认
 * `white-space: normal` 会把它渲染成空格，导致用户输入的多行文本（例如
 * 编号列表 `1.检查\n2.修复\n...`）在气泡里连成一行。这里在 mdast 阶段把
 * 文本节点中的 `\n` 拆成 `break` 节点，最终渲染为 `<br>`，不改变代码块、
 * 行内代码与链接内的原始文本。
 */
interface MdastNode {
	type: string;
	value?: string;
	children?: MdastNode[];
}

export function remarkPreserveSoftLineBreaks() {
	return (tree: MdastNode): void => {
		function visit(node: MdastNode, inLiteral: boolean): void {
			if (!node.children) return;
			const nextChildren: MdastNode[] = [];
			for (const child of node.children) {
				const literal = inLiteral || child.type === "code" || child.type === "inlineCode" || child.type === "link";
				if (child.type !== "text" || literal || !child.value?.includes("\n")) {
					nextChildren.push(child);
					visit(child, literal);
					continue;
				}
				const lines = child.value.split("\n");
				for (let index = 0; index < lines.length; index += 1) {
					if (index > 0) nextChildren.push({ type: "break" });
					const line = lines[index];
					if (line) nextChildren.push({ type: "text", value: line });
				}
			}
			node.children = nextChildren;
		}

		visit(tree, false);
	};
}

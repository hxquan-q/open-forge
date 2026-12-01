// Modified by The Open Forge contributors.
import { describe, expect, it } from "vitest";
import { OutputRingBuffer } from "./output-ring-buffer.js";

describe("OutputRingBuffer", () => {
	it("没超上限时原样返回全部内容", () => {
		const buffer = new OutputRingBuffer(32);
		buffer.push("hello ");
		buffer.push("world");

		expect(buffer.read()).toBe("hello world");
		expect(buffer.isTruncated()).toBe(false);
	});

	it("超出上限丢最旧的块并记下截断", () => {
		const buffer = new OutputRingBuffer(10);
		buffer.push("aaaaa");
		buffer.push("bbbbb");
		buffer.push("ccccc");

		expect(buffer.read()).toBe("bbbbbccccc");
		expect(buffer.isTruncated()).toBe(true);
	});

	it("清空后可再次写入且不残留旧游标状态", () => {
		const buffer = new OutputRingBuffer(6);
		buffer.push("aaaa");
		buffer.push("bbbb");
		buffer.clear();

		buffer.push("cc");
		buffer.push("dd");

		expect(buffer.read()).toBe("ccdd");
		expect(buffer.isTruncated()).toBe(false);
		expect(buffer.length).toBe(4);
	});

	it("持续小块洪水按顺序保留尾部窗口", () => {
		const buffer = new OutputRingBuffer(16);
		const chunks = Array.from({ length: 40 }, (_, index) => `${index % 10}${Math.floor(index / 10) % 10}`);

		for (const chunk of chunks) buffer.push(chunk);

		expect(buffer.read()).toBe(chunks.slice(-8).join(""));
		expect(buffer.isTruncated()).toBe(true);
		expect(buffer.length).toBe(16);
	});

	it("单块超过上限时保留它，不从中间切断字符", () => {
		const buffer = new OutputRingBuffer(4);
		// 表情符号是代理对：按字节切会切出乱码，所以宁可超上限也整块保留。
		buffer.push("🌟🌟🌟🌟🌟");

		expect(buffer.read()).toBe("🌟🌟🌟🌟🌟");
	});

	it("空块不占位", () => {
		const buffer = new OutputRingBuffer(8);
		buffer.push("");

		expect(buffer.read()).toBe("");
		expect(buffer.length).toBe(0);
	});

	it("清空后截断标记也复位", () => {
		const buffer = new OutputRingBuffer(4);
		buffer.push("aaaa");
		buffer.push("bbbb");
		expect(buffer.isTruncated()).toBe(true);

		buffer.clear();

		expect(buffer.read()).toBe("");
		expect(buffer.isTruncated()).toBe(false);
	});
});

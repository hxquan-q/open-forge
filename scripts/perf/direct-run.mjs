// Copyright The Open Forge contributors.
/** 判断脚本是否被直接执行；统一处理符号链接、URL 特殊字符与 Windows 大小写。 */
import { realpathSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** 解析符号链接 / junction / Windows 8.3 短名；路径不存在时原样返回。 */
export function realpathOrSelf(path) {
	try {
		return realpathSync.native(path);
	} catch {
		return path;
	}
}

export function isDirectRun(moduleUrl, argv = process.argv) {
	if (!argv[1]) return false;
	const invoked = realpathOrSelf(resolve(argv[1]));
	const self = realpathOrSelf(fileURLToPath(moduleUrl));
	// Windows 文件系统大小写不敏感，盘符与目录大小写可能因调用方式不同。
	return process.platform === "win32" ? invoked.toLowerCase() === self.toLowerCase() : invoked === self;
}

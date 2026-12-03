<!-- Copyright The Open Forge contributors. -->
## 修复

- 修正 `edit` 在混用 LF/CRLF 的文件中可能把未编辑行统一改成同一种换行的问题，现在只改写实际命中的文本范围。

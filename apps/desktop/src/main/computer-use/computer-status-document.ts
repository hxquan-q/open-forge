// Copyright The Open Forge contributors.
/** Inline document for the floating status bar; kept separate so the preload contract can be tested against the exact markup. */
export const computerStatusDocumentHtml = `<!doctype html>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<style>
:root { color-scheme: light dark; font: menu; }
body { background: Canvas; color: CanvasText; box-sizing: border-box; margin: 0; min-height: 100vh;
  border: 1px solid GrayText; padding: 10px 14px; display: flex; align-items: center; gap: 14px;
  -webkit-app-region: drag; cursor: move; }
p { margin: 0; flex: 1; }
.actions { display: flex; align-items: center; gap: 8px; -webkit-app-region: no-drag; }
button { font: inherit; padding: 6px 10px; white-space: nowrap; -webkit-app-region: no-drag; }
</style>
<p role="status"></p>
<div class="actions"><button type="button" data-action="dock" hidden></button><button type="button" data-action="primary" hidden></button></div>`;

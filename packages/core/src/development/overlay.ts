import { escape as escapeHTML } from "html-escaper";

type OverlayError = Error & {
  title?: string;
  hint?: string;
  frame?: string;
  loc?: { file?: string; line: number; column: number };
};

export function renderErrorOverlay(error: OverlayError, assetBase: string): string {
  const detail = JSON.stringify({
    name: error.name,
    title: error.title,
    message: escapeHTML(error.message),
    hint: error.hint && escapeHTML(error.hint),
    frame: error.frame,
    loc: error.loc,
    stack: error.stack ?? "",
  }).replaceAll("<", "\\u003c");
  return `<!DOCTYPE html><title>${escapeHTML(error.name)}</title><body><script type="module">
    import { ErrorOverlay } from "${assetBase}/@vite/client";
    document.body.append(new ErrorOverlay(${detail}));
  </script></body>`;
}

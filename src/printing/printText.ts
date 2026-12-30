function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Builds the standalone document handed to the printer. It contains only the
 * editor's text, so the rest of the app's UI never reaches the printout.
 */
export function buildPrintDocument(text: string, title: string): string {
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>${escapeHtml(title)}</title>
<style>
  @page { margin: 16mm; }
  html, body { margin: 0; padding: 0; background: #fff; color: #000; }
  pre {
    margin: 0;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, "Liberation Mono", monospace;
    font-size: 11pt;
    line-height: 1.45;
    tab-size: 4;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
</style>
</head>
<body>
<pre>${escapeHtml(text)}</pre>
</body>
</html>`;
}

/**
 * Sends the given text to the system print dialog through an off-screen
 * iframe. The iframe is removed once printing finishes.
 */
export function printText(text: string, title: string): void {
  if (typeof document === "undefined") return;

  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-hidden", "true");
  iframe.tabIndex = -1;
  iframe.style.position = "fixed";
  iframe.style.left = "-9999px";
  iframe.style.top = "0";
  iframe.style.width = "0";
  iframe.style.height = "0";
  iframe.style.border = "0";
  document.body.appendChild(iframe);

  const printWindow = iframe.contentWindow;
  const printDocument = iframe.contentDocument;
  if (!printWindow || !printDocument) {
    iframe.remove();
    return;
  }

  printDocument.open();
  printDocument.write(buildPrintDocument(text, title));
  printDocument.close();

  let cleanedUp = false;
  let fallbackTimer = 0;
  const cleanup = (): void => {
    if (cleanedUp) return;
    cleanedUp = true;
    window.clearTimeout(fallbackTimer);
    iframe.remove();
  };

  printWindow.addEventListener("afterprint", cleanup, { once: true });

  printWindow.focus();
  printWindow.print();

  // `afterprint` is not fired in every browser, so make sure the frame is
  // eventually released even if the event never arrives.
  fallbackTimer = window.setTimeout(cleanup, 60_000);
}

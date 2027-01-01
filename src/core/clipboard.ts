// Copy text – Clipboard API on https, textarea fallback on http (wall panels on the LAN).
export async function copyText(text: string, host: Node = document.body): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    host.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

/** save text as a file (when the clipboard is not available, or the text is too long to paste) */
export function downloadText(name: string, text: string, type = 'application/json'): boolean {
  try {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return true;
  } catch {
    return false;
  }
}

/** GitHub takes at most 65 536 characters in an issue text – above this an export goes into a file */
export const PASTE_LIMIT = 60_000;

/** gives an export for a bug report to the user – into the clipboard, or as a file; returns the text key that says so */
export async function handOver(text: string, file: string, host?: Node): Promise<string> {
  if (text.length <= PASTE_LIMIT && (await copyText(text, host))) return 'ui.export_done';
  return downloadText(file, text) ? 'ui.export_file' : 'ui.export_failed';
}

import type { ChatMessage } from '../types/vtuber';

function downloadBlob(content: string, mimeType: string, filename: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function csvEscape(value: string): string {
  const safe = value.replace(/\r?\n/g, ' ').replace(/"/g, '""');
  // Prefix formula-leading characters to keep spreadsheet exports safe.
  const neutralized = /^[=+\-@\t\r]/.test(safe) ? `'${safe}` : safe;
  return `"${neutralized}"`;
}

export function exportChatMessages(
  messages: ChatMessage[],
  format: 'txt' | 'csv' | 'json',
  channelLabel = 'kairo-stage'
) {
  const ordered = [...messages].reverse(); // chronological oldest -> newest
  const stamp = new Date().toISOString().slice(0, 19).replace(/:/g, '-');
  const safeLabel = channelLabel.toLowerCase().replace(/[^a-z0-9-_]+/g, '-').replace(/^-|-$/g, '') || 'chat';

  if (format === 'json') {
    downloadBlob(
      JSON.stringify(ordered, null, 2),
      'application/json;charset=utf-8',
      `${safeLabel}-chat-${stamp}.json`
    );
    return;
  }

  if (format === 'csv') {
    const header = 'timestamp,platform,author,is_reply,message';
    const rows = ordered.map((m) =>
      [
        csvEscape(new Date(m.timestamp).toISOString()),
        csvEscape(m.platform),
        csvEscape(m.author),
        csvEscape(m.isReply ? 'yes' : 'no'),
        csvEscape(m.text),
      ].join(',')
    );
    downloadBlob(
      [header, ...rows].join('\n'),
      'text/csv;charset=utf-8',
      `${safeLabel}-chat-${stamp}.csv`
    );
    return;
  }

  const lines = ordered.map((m) => {
    const time = new Date(m.timestamp).toLocaleTimeString();
    const tag = m.platform.toUpperCase();
    return `[${time}] [${tag}] ${m.author}: ${m.text}`;
  });
  downloadBlob(
    lines.join('\n'),
    'text/plain;charset=utf-8',
    `${safeLabel}-chat-${stamp}.txt`
  );
}

/**
 * Approximates Discord's markdown for the preview. The input is escaped before
 * any tag is added, and Angular still sanitizes the result in [innerHTML].
 */
export function renderDiscordMarkdown(source: string, blocks = true): string {
  const escaped = source.replace(/[&<>"']/g, char =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
  // Odd positions are code, which must stay literal.
  return escaped.split(/(```[\s\S]+?```|`[^`\n]+`)/).map((part, index) => {
    if (index % 2) {
      return part.startsWith('```') && part.length > 6
        ? `<pre>${part.slice(3, -3).replace(/^\w*\n/, '')}</pre>`
        : `<code>${part.slice(1, -1)}</code>`;
    }
    return inline(blocks ? blockLines(part) : part);
  }).join('');
}

function blockLines(text: string): string {
  return text
    .replace(/^(#{1,3}) (.+)\n?/gm, (_match, hashes: string, title: string) => `<h${hashes.length + 3}>${title}</h${hashes.length + 3}>`)
    .replace(/^-# (.+)\n?/gm, '<small>$1</small>\n')
    .replace(/^&gt; (.+)\n?/gm, '<blockquote>$1</blockquote>')
    .replace(/^[-*] (.+)$/gm, '• $1');
}

function inline(text: string): string {
  return text
    .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^\w/])__(.+?)__(?!\w)/g, '$1<u>$2</u>')
    .replace(/\*([^*\n]+)\*/g, '<em>$1</em>')
    .replace(/(^|[^\w/])_([^_\n]+)_(?!\w)/g, '$1<em>$2</em>')
    .replace(/~~(.+?)~~/g, '<s>$1</s>')
    .replace(/\n/g, '<br>');
}

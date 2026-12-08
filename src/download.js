/**
 * Saves data as a file through the browser's download.
 * @param {Blob|string} data - A Blob, or text.
 * @param {string} filename
 * @param {string} [type] - MIME type, used when `data` is text.
 */
export function downloadFile(data, filename, type = 'text/plain') {
    const blob = data instanceof Blob ? data : new Blob([data], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

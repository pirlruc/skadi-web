/** Give a file to the person, without sending it anywhere. */
export function download(file: Blob, name: string): void {
  const address = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = address;
  link.download = name;
  link.click();
  // The browser needs the address until it has started to save.
  window.setTimeout(() => URL.revokeObjectURL(address), 10_000);
}

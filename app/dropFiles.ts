// Turns a browser drop event into a flat File[] — including files inside a
// dropped folder, recursively. Browser support note: DataTransferItem's
// webkitGetAsEntry() (despite the vendor prefix) is what every engine
// actually implements for this; there's no unprefixed standard equivalent.
// Falls back to dataTransfer.files (loose files only, no folder walking)
// for the rare case items/webkitGetAsEntry aren't available at all.
export async function collectFilesFromDataTransfer(dataTransfer: DataTransfer): Promise<File[]> {
  const items = dataTransfer.items;
  if (!items || items.length === 0) {
    return Array.from(dataTransfer.files ?? []);
  }

  const entries: FileSystemEntry[] = [];
  for (let i = 0; i < items.length; i++) {
    const entry = items[i].webkitGetAsEntry?.();
    if (entry) entries.push(entry);
  }

  if (entries.length === 0) {
    return Array.from(dataTransfer.files ?? []);
  }

  const files: File[] = [];

  async function walk(entry: FileSystemEntry): Promise<void> {
    if (entry.isFile) {
      const file = await new Promise<File>((resolve, reject) => (entry as FileSystemFileEntry).file(resolve, reject));
      files.push(file);
    } else if (entry.isDirectory) {
      const reader = (entry as FileSystemDirectoryEntry).createReader();
      // readEntries() only returns a batch at a time (spec quirk, not a
      // real page-size choice) — must call it repeatedly until it returns
      // empty to get every child of a large folder.
      const readBatch = (): Promise<FileSystemEntry[]> =>
        new Promise((resolve, reject) => reader.readEntries(resolve, reject));
      let batch = await readBatch();
      const children: FileSystemEntry[] = [];
      while (batch.length > 0) {
        children.push(...batch);
        batch = await readBatch();
      }
      await Promise.all(children.map(walk));
    }
  }

  await Promise.all(entries.map(walk));
  return files;
}

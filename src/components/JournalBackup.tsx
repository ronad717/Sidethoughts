// Backup buttons for the journal, which exists only in this browser.
import { toast } from "sonner";
import { exportJournal, importJournal } from "@/lib/local-journal";
import { Button } from "@/components/ui/button";

async function download() {
  try {
    const url = URL.createObjectURL(new Blob([await exportJournal()], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `sidethoughts-journal-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
  } catch {
    toast.error("Couldn't create the backup.");
  }
}

async function restore(input: HTMLInputElement) {
  const file = input.files?.[0];
  if (!file) return;
  try {
    const added = await importJournal(await file.text());
    toast.success(`Restored ${added} item${added === 1 ? "" : "s"}. Reopen the journal to see them.`);
  } catch {
    toast.error("That file isn't a SideThoughts backup.");
  }
  input.value = "";
}

export function JournalBackup() {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
      <span className="flex-1">Saved only on this device. Clearing browser data or losing the device deletes it.</span>
      <Button size="sm" variant="secondary" onClick={() => void download()}>Download backup</Button>
      <label className="cursor-pointer underline">
        Restore backup
        <input type="file" accept="application/json,.json" className="sr-only" onChange={(e) => void restore(e.currentTarget)} />
      </label>
    </div>
  );
}

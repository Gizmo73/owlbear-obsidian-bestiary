// Layout snapshots as JSON files in a vault folder, and the window to restore them from.
// They're kept out of data.json so that losing or damaging that file doesn't lose them too.

import { App, Modal, Notice, Setting, normalizePath } from "obsidian";
import {
  addLayoutBack,
  hasOwnLayouts,
  layoutState,
  makeSnapshot,
  parseSnapshot,
  restoreSnapshot,
  snapshotFileName,
  snapshotFiles,
  snapshotsToPrune,
  type LayoutData,
  type LayoutSnapshot,
  type SnapshotReason,
} from "../shared/layouts";

export const DEFAULT_BACKUP_FOLDER = "Statblock Backups";
const KEEP = 10;

export interface BackupHost {
  app: App;
  /** Vault folder for the snapshots. */
  backupFolder(): string;
}

export class LayoutBackups {
  /** The layouts as last saved, so a save that changes them can keep the previous version. */
  private saved: string | null = null;
  /** Snapshots are written one at a time. */
  private queue: Promise<unknown> = Promise.resolve();

  constructor(private host: BackupHost) {}

  private get adapter() {
    return this.host.app.vault.adapter;
  }

  get folder(): string {
    return normalizePath(this.host.backupFolder().trim() || DEFAULT_BACKUP_FOLDER);
  }

  /** Plugin start: remember the layouts and keep a snapshot of them. */
  async startup(data: LayoutData): Promise<void> {
    this.remember(data);
    await this.write(layoutState(data), "startup");
  }

  /** The layouts changed without this plugin saving them (sync). */
  remember(data: LayoutData) {
    this.saved = layoutState(data);
  }

  /** Call on every save: if a layout changed, was added or deleted, keep a snapshot of how it was. */
  async saving(data: LayoutData): Promise<void> {
    const now = layoutState(data);
    const before = this.saved;
    this.saved = now;
    if (before !== null && before !== now) await this.write(before, "before-change");
  }

  /** Returns false if there was nothing new to write; tells the user if it failed. */
  write(state: string, reason: SnapshotReason): Promise<boolean> {
    const run = this.queue.then(() => this.writeNow(state, reason)).catch((err) => {
      console.error("[owlbear-bestiary-bridge] layout backup failed", err);
      new Notice(`Statblock layouts could not be backed up: ${(err as Error).message}`, 10000);
      return false;
    });
    this.queue = run;
    return run;
  }

  private async writeNow(state: string, reason: SnapshotReason): Promise<boolean> {
    if (!hasOwnLayouts(JSON.parse(state) as LayoutData)) return false;
    const folder = this.folder;
    const newest = (await this.list())[0];
    if (newest) {
      const snapshot = await this.read(newest);
      if (snapshot && layoutState(snapshot) === state) return false;
    }
    if (!(await this.adapter.exists(folder))) await this.adapter.mkdir(folder);
    const now = new Date();
    await this.adapter.write(`${folder}/${snapshotFileName(reason, now)}`, JSON.stringify(makeSnapshot(state, reason, now), null, 2));
    for (const old of snapshotsToPrune(await this.list(), KEEP)) await this.adapter.remove(`${folder}/${old}`);
    return true;
  }

  /** Snapshot file names, newest first. */
  async list(): Promise<string[]> {
    if (!(await this.adapter.exists(this.folder))) return [];
    const { files } = await this.adapter.list(this.folder);
    return snapshotFiles(files.map((f) => f.slice(f.lastIndexOf("/") + 1)));
  }

  async read(file: string): Promise<LayoutSnapshot | null> {
    return parseSnapshot(await this.adapter.read(`${this.folder}/${file}`));
  }
}

const REASON_TEXT: Record<SnapshotReason, string> = {
  startup: "When Obsidian started",
  "before-change": "Before a layout was changed",
  "before-import": "Before importing from Fantasy Statblocks",
  manual: "Backed up by hand",
};

/** Lists the snapshots; puts back one layout, or all of them. */
export class RestoreLayoutsModal extends Modal {
  constructor(
    app: App,
    private backups: LayoutBackups,
    private data: LayoutData,
    /** Saves and redraws after `data` changed. The save itself snapshots what was there before. */
    private changed: () => Promise<void>,
  ) {
    super(app);
  }

  async onOpen() {
    this.titleEl.setText("Restore layouts");
    const { contentEl } = this;
    contentEl.empty();
    const files = await this.backups.list();
    if (!files.length) {
      contentEl.createEl("p", { text: `No backups yet in "${this.backups.folder}".` });
      return;
    }
    contentEl.createEl("p", {
      text: "Restoring one layout adds it beside the ones you have. Restoring all replaces them; what you have now is backed up first.",
    });
    for (const file of files) {
      const snapshot = await this.backups.read(file);
      if (!snapshot) continue;
      new Setting(contentEl)
        .setHeading()
        .setName(new Date(snapshot.createdAt).toLocaleString())
        .setDesc(REASON_TEXT[snapshot.reason] ?? "")
        .addButton((b) =>
          b.setButtonText("Restore all").onClick(async () => {
            restoreSnapshot(this.data, snapshot);
            await this.finish(`Restored ${snapshot.layouts.length} layout${snapshot.layouts.length === 1 ? "" : "s"}.`);
          }),
        );
      for (const layout of [...snapshot.layouts, ...Object.values(snapshot.defaultLayouts).filter((l) => l.edited)]) {
        new Setting(contentEl).setName(layout.name).addButton((b) =>
          b.setButtonText("Restore").onClick(async () => {
            const added = addLayoutBack(this.data, layout, "restored");
            if (!added) new Notice(`"${layout.name}" is already there, unchanged.`);
            else await this.finish(`Restored "${added.name}".`);
          }),
        );
      }
    }
  }

  private async finish(message: string) {
    await this.changed();
    new Notice(message);
    this.close();
  }
}

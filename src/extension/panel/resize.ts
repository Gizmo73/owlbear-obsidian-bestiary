// The panel's width: drag its right edge, or focus the edge and use the arrow keys.
// It's remembered in this browser, so the panel opens at the same width next time.
import OBR from "@owlbear-rodeo/sdk";
import { getPanelWidth, PANEL_WIDTH, setPanelWidth } from "../common";

/** Space left beside the panel, so it always fits on the screen. */
const MARGIN = 32;
const KEY_STEP = 20;

/** Within the smallest width and the window. The window can be smaller than the one the width was chosen in. */
async function fit(width: number): Promise<number> {
  const window = await OBR.viewport.getWidth().catch(() => Infinity);
  return Math.round(Math.max(PANEL_WIDTH, Math.min(width, window - MARGIN)));
}

/** Give the panel its remembered width. The background page does this too, so it opens that wide. */
export async function applyPanelWidth() {
  await OBR.action.setWidth(await fit(getPanelWidth())).catch(() => undefined);
}

export function addResizeHandle() {
  const handle = document.createElement("div");
  handle.className = "resize";
  handle.tabIndex = 0;
  handle.title = "Drag to change the width. Double-click to reset it.";
  handle.setAttribute("role", "separator");
  handle.setAttribute("aria-orientation", "vertical");
  handle.setAttribute("aria-label", "Panel width");
  document.body.append(handle);

  // One change at a time: the pointer moves faster than Owlbear can resize the panel.
  let wanted: number | null = null;
  let busy = false;
  async function resize(width: number) {
    wanted = width;
    if (busy) return;
    busy = true;
    while (wanted !== null) {
      const next: number = await fit(wanted);
      wanted = null;
      setPanelWidth(next);
      await OBR.action.setWidth(next).catch(() => undefined);
    }
    busy = false;
  }

  /** From the pointer to the panel's right edge, while dragging. */
  let grip: number | null = null;
  handle.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    grip = window.innerWidth - e.clientX;
    handle.setPointerCapture(e.pointerId);
    handle.classList.add("on");
  });
  handle.addEventListener("pointermove", (e) => {
    if (grip !== null) void resize(e.clientX + grip);
  });
  handle.addEventListener("lostpointercapture", () => {
    grip = null;
    handle.classList.remove("on");
  });
  handle.addEventListener("dblclick", () => void resize(PANEL_WIDTH));
  handle.addEventListener("keydown", (e) => {
    const step = { ArrowLeft: -KEY_STEP, ArrowRight: KEY_STEP }[e.key];
    if (!step) return;
    e.preventDefault();
    void resize((wanted ?? window.innerWidth) + step);
  });
}

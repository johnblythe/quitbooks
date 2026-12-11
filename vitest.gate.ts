// Machine-wide cap on concurrent vitest runs (local only; skipped on CI).
// Several coding agents share one 16 GB Mac. Without this, parallel full-suite
// runs swap the machine to death. A run waits here for a free slot before any
// test worker starts. Override with VITEST_GATE_SLOTS=N (0 disables).
import { readFileSync, rmSync, writeFileSync, mkdirSync, statSync } from "node:fs";
import { join } from "node:path";

const SLOTS = Number(process.env.VITEST_GATE_SLOTS ?? 2);
const DIR = "/tmp/vitest-gate"; // fixed path: agents may run with TMPDIR unset
const MAX_WAIT_MS = 20 * 60 * 1000;

const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};

function tryTake(slot: string): boolean {
  try {
    writeFileSync(slot, String(process.pid), { flag: "wx" });
    return true;
  } catch {
    // Slot held. Free it if the holder is dead (crashed run).
    try {
      const pid = Number(readFileSync(slot, "utf8").trim());
      const fresh = Date.now() - statSync(slot).mtimeMs < 10_000;
      if (!pid && fresh) return false; // being written right now
      if (!pid || !alive(pid)) rmSync(slot, { force: true });
    } catch {
      /* raced with another run; try again next loop */
    }
    return false;
  }
}

export default async function setup() {
  if (process.env.CI || !(SLOTS > 0)) return;
  mkdirSync(DIR, { recursive: true });
  const start = Date.now();
  let warned = false;
  for (;;) {
    for (let i = 0; i < SLOTS; i++) {
      const slot = join(DIR, `slot-${i}`);
      if (tryTake(slot)) {
        return () => {
          try {
            if (readFileSync(slot, "utf8").trim() === String(process.pid)) rmSync(slot);
          } catch {
            /* already gone */
          }
        };
      }
    }
    if (Date.now() - start > MAX_WAIT_MS) {
      console.warn("[vitest-gate] waited 20 min for a slot; running anyway");
      return;
    }
    if (!warned) {
      console.warn(`[vitest-gate] ${SLOTS} test runs already active on this machine; waiting for a slot...`);
      warned = true;
    }
    await new Promise((r) => setTimeout(r, 2000));
  }
}

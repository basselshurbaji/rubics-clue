// Regenerates the README screenshots from a running dev server.
//   npm run dev  (then)  node scripts/screenshots.mjs [baseUrl]
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";

const BASE = process.argv[2] ?? "http://localhost:5173";
const OUT = "docs/screenshots";
mkdirSync(OUT, { recursive: true });

const browser = await chromium.launch({
  args: [
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--use-fake-ui-for-media-stream",
    "--use-fake-device-for-media-stream",
  ],
});
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function page(path, { cube = null } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, colorScheme: "dark" });
  await ctx.grantPermissions(["camera"]);
  const p = await ctx.newPage();
  p.on("pageerror", (e) => console.error("pageerror:", e.message));
  await p.goto(`${BASE}/#/`);
  if (cube) {
    // A scrambled real cube, as if scanned (white on top, green front).
    await p.evaluate(async (alg) => {
      const m = await import("/src/cube/facelets.ts");
      const model = await import("/src/cube/model.ts");
      const flat = m.applyAlg(m.toFlat(model.solvedState()), alg);
      localStorage.setItem("rubics-clue.progress.v1", JSON.stringify({ completed: ["meet", "moves", "algorithm"], seen: [], cube: flat, cubeUpdatedAt: Date.now() }));
    }, cube);
  }
  await p.goto(`${BASE}/${path}`);
  await p.reload();
  await wait(2500);
  return p;
}
const shot = async (p, name) => {
  await p.screenshot({ path: `${OUT}/${name}.png` });
  console.log("saved", name);
};
const click = async (p, text, opts = {}) => {
  await p.getByRole("button", { name: text, ...opts }).first().click();
  await wait(600);
};

// 1. Home
let p = await page("#/");
await shot(p, "01-home");

// 2. Course overview
p = await page("#/learn");
await shot(p, "02-course");

// 3. Lesson 1: centers highlighted
p = await page("#/lesson/meet");
await click(p, "Next →");
await wait(2500);
await shot(p, "03-lesson-pieces");

// 4. Lesson 2: your first move
p = await page("#/lesson/moves");
await click(p, "Next →");
await p.keyboard.press("r");
await wait(1200);
await shot(p, "04-lesson-moves");

// 5. Lesson 7: recognise the case
p = await page("#/lesson/middle");
await click(p, "6", { exact: true });
await click(p, "Next →");
await click(p, "Next →");
await click(p, "Right (orange is on the right)");
await wait(800);
await shot(p, "05-lesson-recognise");

// 6-7. Coach on the learner's cube, and the real-cube check
p = await page("#/lesson/daisy", { cube: "R U2 F' L D2 B R' U F2 L' D B2 U' R2 F" });
await click(p, "Yellow", { exact: true });
await click(p, "Next →");
await click(p, "Next →");
await click(p, "Next →");
await wait(1500);
for (let i = 0; i < 8; i++) {
  if (await p.getByText("Does your cube look like this now?").isVisible().catch(() => false)) {
    await shot(p, "07-coach-check");
    break;
  }
  if (i === 1) await shot(p, "06-coach-step");
  await click(p, /Show me|Replay/);
  await wait(4500);
  await click(p, /Next/);
  await wait(1200);
}

// 8. Camera scan (fake camera feed in headless Chrome)
p = await page("#/learn");
await click(p, /^Scan$|Rescan/);
await wait(3000);
await shot(p, "08-scan");

// 9. Mixed practice
p = await page("#/practice");
await shot(p, "09-practice");

await browser.close();

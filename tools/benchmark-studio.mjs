// Development only. Use the Playwright installation for tools/capture-demo.mjs.
// No user logs, live worker or external page. Count real WebGL draws, not idle RAF callbacks.
import { createRequire } from "node:module";
import { once } from "node:events";
import assert from "node:assert/strict";
import { createDemoServer } from "./demo-server.mjs";

const { chromium } = createRequire(import.meta.url)("playwright");
const server = createDemoServer();
server.listen(0, "127.0.0.1");
await once(server, "listening");
const origin = "http://127.0.0.1:" + server.address().port;
let browser;
try {
  browser = await chromium.launch({ args: ["--enable-unsafe-swiftshader", "--use-angle=swiftshader"] });
  const data = await (await fetch(origin + "/api/status")).json();
  assert.equal(data.demo, true);
  for (const count of [1, 6, 16]) {
    const page = await browser.newPage({ viewport: { width: 533, height: 854 } });
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("**/*", (r) =>
      new URL(r.request().url()).origin === origin ? r.continue() : r.abort(),
    );
    await page.addInitScript(
      ({ data, count }) => {
        const feed = data.studio_runtime;
        feed.agents = Array.from({ length: count }, (_, i) => ({
          ...feed.agents[0],
          id: "test-" + i,
          display_name: "Codex · " + String(i).padStart(4, "0"),
          runtime: "codex",
          assigned_zone: "lab",
          activity: "coding",
          presence: "active",
          signal_age_seconds: 0,
        }));
        const Source = window.EventSource;
        window.EventSource = class extends EventTarget {
          constructor(url) {
            super();
            if (url !== "/api/status/stream") return new Source(url);
            const send = () => {
              const now = Date.now();
              data.generatedAt = new Date(now).toISOString();
              feed.generated_at = now / 1000;
              for (const a of feed.agents) a.last_signal_at = feed.generated_at;
              this.dispatchEvent(new MessageEvent("status", { data: JSON.stringify(data) }));
            };
            queueMicrotask(send);
            this.timer = setInterval(send, 2000);
          }
          close() {
            clearInterval(this.timer);
          }
        };
        let draws = 0;
        for (const name of ["drawElements", "drawElementsInstanced", "drawArrays", "drawArraysInstanced"]) {
          const original = WebGL2RenderingContext.prototype[name];
          WebGL2RenderingContext.prototype[name] = function (...args) {
            draws++;
            return original.apply(this, args);
          };
        }
        window.samples = [];
        function sample(t) {
          if (draws > 0) window.samples.push({ t, draws });
          draws = 0;
          requestAnimationFrame(sample);
        }
        requestAnimationFrame(sample);
      },
      { data, count },
    );
    await page.goto(origin);
    await page.waitForFunction((n) => document.querySelectorAll(".studio-person-label").length === n, count, {
      timeout: 15000,
    });
    await page.waitForTimeout(2100);
    await page.evaluate(() => {
      window.samples = [];
    });
    await page.waitForTimeout(5500);
    const { samples, agents, renderer } = await page.evaluate(() => {
      const gl = document.querySelector("#studio-viewport canvas").getContext("webgl2");
      return {
        samples: window.samples,
        agents: document.querySelectorAll('.studio-person-label[data-phase="working"][data-posture="seated"]')
          .length,
        renderer: gl.getParameter(gl.getExtension("WEBGL_debug_renderer_info").UNMASKED_RENDERER_WEBGL),
      };
    });
    assert.equal(agents, count);
    assert.deepEqual(errors, []);
    assert.ok(samples.length > 3);
    const times = samples
      .slice(1)
      .map(({ t }, i) => t - samples[i].t)
      .sort((a, b) => a - b);
    const rate = (times.length * 1000) / (samples.at(-1).t - samples[0].t);
    const calls = samples.map((f) => f.draws).sort((a, b) => a - b);
    if (count === 1) console.log(renderer);
    console.log({
      agents,
      fps: +rate.toFixed(1),
      p95ms: +times[Math.floor(times.length * 0.95)].toFixed(1),
      medianDraws: calls[Math.floor(calls.length / 2)],
    });
    await page.close();
  }
} finally {
  await browser?.close();
  server.close();
}

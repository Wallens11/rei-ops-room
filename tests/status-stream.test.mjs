import test from "node:test";
import assert from "node:assert/strict";

import {
  STATUS_FRESHNESS_TIMEOUT_MS,
  createStatusTransport
} from "../public/status-stream.js";

class FakeEventSource {
  constructor(url) {
    this.url = url;
    this.closed = false;
    this.listeners = new Map();
    this.onopen = null;
    this.onmessage = null;
    this.onerror = null;
  }

  addEventListener(type, handler) {
    const handlers = this.listeners.get(type) || [];
    handlers.push(handler);
    this.listeners.set(type, handlers);
  }

  emit(type, payload = {}) {
    for (const handler of this.listeners.get(type) || []) {
      handler(payload);
    }
  }

  emitOpen() {
    this.emit("open");
    this.onopen?.();
  }

  emitMessage(data) {
    const payload = { data };
    this.emit("status", payload);
    this.onmessage?.(payload);
  }

  emitError(error = new Error("stream failed")) {
    this.emit("error", error);
    this.onerror?.(error);
  }

  close() {
    this.closed = true;
  }
}

function createFakeTimers() {
  const intervals = [];
  const timeouts = [];

  return {
    intervals,
    timeouts,
    api: {
      setInterval(fn, ms) {
        const handle = { fn, ms, cleared: false };
        intervals.push(handle);
        return handle;
      },
      clearInterval(handle) {
        if (handle) {
          handle.cleared = true;
        }
      },
      setTimeout(fn, ms) {
        const handle = { fn, ms, cleared: false };
        timeouts.push(handle);
        return handle;
      },
      clearTimeout(handle) {
        if (handle) {
          handle.cleared = true;
        }
      }
    }
  };
}

test("createStatusTransport consumes SSE messages when EventSource is available", () => {
  const source = [];
  const statuses = [];
  const modes = [];

  const transport = createStatusTransport({
    streamUrl: "/api/status/stream",
    statusUrl: "/api/status",
    EventSourceCtor: class extends FakeEventSource {
      constructor(url) {
        super(url);
        source.push(this);
      }
    },
    fetchImpl: async () => {
      throw new Error("polling should not run");
    },
    onStatus(status) {
      statuses.push(status);
    },
    onModeChange(mode) {
      modes.push(mode);
    }
  });

  transport.start();
  source[0].emitOpen();
  source[0].emitMessage(JSON.stringify({ room: { phase: "execution" } }));

  assert.equal(source[0].url, "/api/status/stream");
  assert.equal(transport.getMode(), "stream");
  assert.deepEqual(statuses, [{ room: { phase: "execution" } }]);
  assert.deepEqual(modes, ["stream"]);
});

test("createStatusTransport falls back to polling when EventSource is unavailable", async () => {
  const timers = createFakeTimers();
  const fetchCalls = [];
  const statuses = [];
  const modes = [];

  const transport = createStatusTransport({
    streamUrl: "/api/status/stream",
    statusUrl: "/api/status",
    EventSourceCtor: null,
    fetchImpl: async (url) => {
      fetchCalls.push(url);
      return {
        ok: true,
        json: async () => ({ room: { phase: "standby" } })
      };
    },
    timers: timers.api,
    onStatus(status) {
      statuses.push(status);
    },
    onModeChange(mode) {
      modes.push(mode);
    }
  });

  await transport.start();
  await Promise.resolve();

  assert.equal(transport.getMode(), "polling");
  assert.deepEqual(fetchCalls, ["/api/status"]);
  assert.deepEqual(statuses, [{ room: { phase: "standby" } }]);
  assert.deepEqual(modes, ["polling"]);
  assert.equal(timers.intervals.length, 1);

  transport.stop();
  assert.equal(timers.intervals[0].cleared, true);
});

test("createStatusTransport switches to polling after a stream error", async () => {
  const timers = createFakeTimers();
  const source = [];
  const fetchCalls = [];
  const modes = [];

  const transport = createStatusTransport({
    streamUrl: "/api/status/stream",
    statusUrl: "/api/status",
    EventSourceCtor: class extends FakeEventSource {
      constructor(url) {
        super(url);
        source.push(this);
      }
    },
    fetchImpl: async (url) => {
      fetchCalls.push(url);
      return {
        ok: true,
        json: async () => ({ room: { phase: "execution" } })
      };
    },
    timers: timers.api,
    onStatus() {},
    onModeChange(mode) {
      modes.push(mode);
    }
  });

  transport.start();
  source[0].emitError();
  await Promise.resolve();

  assert.equal(source[0].closed, false);
  assert.equal(transport.getMode(), "polling");
  assert.deepEqual(fetchCalls, ["/api/status"]);
  assert.deepEqual(modes, ["polling"]);
  assert.equal(timers.intervals.length, 1);
});

test("createStatusTransport drops a silent stream after the freshness watchdog expires", async () => {
  const timers = createFakeTimers();
  const source = [];
  const fetchCalls = [];
  const errors = [];

  const transport = createStatusTransport({
    EventSourceCtor: class extends FakeEventSource {
      constructor(url) {
        super(url);
        source.push(this);
      }
    },
    fetchImpl: async (url) => {
      fetchCalls.push(url);
      return {
        ok: true,
        json: async () => ({ room: { phase: "standby" } })
      };
    },
    timers: timers.api,
    onTransportError(error) {
      errors.push(error);
    }
  });

  transport.start();
  source[0].emitOpen();
  const watchdog = timers.timeouts.find(
    (handle) => handle.ms === STATUS_FRESHNESS_TIMEOUT_MS && !handle.cleared
  );
  assert.ok(watchdog, "expected an armed stream freshness watchdog");

  watchdog.fn();
  await Promise.resolve();

  assert.equal(source[0].closed, true);
  assert.equal(transport.getMode(), "polling");
  assert.deepEqual(fetchCalls, ["/api/status"]);
  assert.match(errors[0]?.message || "", /stale/i);
});

test("late fallback polls cannot replace a newer snapshot, reopen a handoff or mark SSE offline", async () => {
  const timers = createFakeTimers();
  const calls = [];
  const received = [];
  let source;
  const transport = createStatusTransport({
    EventSourceCtor: class extends FakeEventSource {
      constructor(url) { super(url); source = this; }
    },
    timers: timers.api,
    fetchImpl: () => new Promise((resolve, reject) => calls.push({resolve, reject})),
    onStatus: status => received.push(status),
    onTransportError: error => received.push(error.message)
  });
  transport.start();
  source.emitError(new Error("down"));
  timers.intervals[0].fn();
  calls[1].resolve({ok:true, json:async () => "new poll"});
  await new Promise(resolve => setImmediate(resolve));
  calls[0].resolve({ok:true, json:async () => "old poll"});
  timers.intervals[0].fn();
  source.emitMessage(JSON.stringify("stream"));
  calls[2].reject(new Error("late failure"));
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(received, ["down", "new poll", "stream"]);
  transport.stop();
});

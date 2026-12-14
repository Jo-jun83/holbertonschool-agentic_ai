"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { findFirstPendingAction, readAndDisplayAction } = require("./index");

test("returns the action of the first pending task", () => {
  const tasks = [
    { id: 1, action: "sync_database", status: "pending" },
    { id: 2, action: "clear_cache", status: "pending" },
  ];

  assert.equal(findFirstPendingAction(tasks), "sync_database");
});

test("returns undefined for an empty array", () => {
  assert.equal(findFirstPendingAction([]), undefined);
});

test("returns undefined when no task is pending", () => {
  const tasks = [
    { id: 1, action: "sync_database", status: "done" },
    { id: 2, action: "clear_cache", status: "pending " },
  ];

  assert.equal(findFirstPendingAction(tasks), undefined);
});

test("requires an array", () => {
  assert.throws(
    () => findFirstPendingAction({ status: "pending", action: "sync_database" }),
    /must contain an array/,
  );
});

test("rejects malformed task entries", () => {
  assert.throws(
    () =>
      findFirstPendingAction([
        { status: "pending", action: "sync_database" },
        null,
      ]),
    /entry 1 must be an object/,
  );
  assert.throws(
    () => findFirstPendingAction([{ status: "pending" }]),
    /must have a string action/,
  );
});

test("reports unreadable and malformed files without throwing", (t) => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "task-monitor-"));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true }));

  const missingFile = path.join(directory, "missing.json");
  const malformedFile = path.join(directory, "malformed.json");
  fs.writeFileSync(malformedFile, "{");

  const error = t.mock.method(console, "error", () => {});
  assert.equal(readAndDisplayAction(missingFile), false);
  assert.equal(readAndDisplayAction(malformedFile), false);
  assert.equal(error.mock.callCount(), 2);
  assert.match(error.mock.calls[0].arguments[0], /Unable to read or parse/);
  assert.match(error.mock.calls[1].arguments[0], /Unable to read or parse/);
});

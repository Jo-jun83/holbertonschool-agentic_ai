"use strict";

const fs = require("node:fs");
const path = require("node:path");

const TASKS_FILE = path.join(__dirname, "tasks.json");
const READ_INTERVAL_MS = 5000;

function findFirstPendingAction(tasks) {
  if (!Array.isArray(tasks)) {
    throw new TypeError("tasks.json must contain an array");
  }

  tasks.forEach((task, index) => {
    if (!task || typeof task !== "object" || Array.isArray(task)) {
      throw new TypeError(`tasks.json entry ${index} must be an object`);
    }

    if (task.status === "pending" && typeof task.action !== "string") {
      throw new TypeError(
        `pending task at index ${index} must have a string action`,
      );
    }
  });

  const task = tasks.find((item) => item.status === "pending");
  return task ? task.action : undefined;
}

function readAndDisplayAction(tasksFile = TASKS_FILE) {
  let tasks;
  try {
    tasks = JSON.parse(fs.readFileSync(tasksFile, "utf8"));
  } catch (error) {
    console.error(`Unable to read or parse ${tasksFile}: ${error.message}`);
    return false;
  }

  let action;
  try {
    action = findFirstPendingAction(tasks);
  } catch (error) {
    console.error(`Invalid task data in ${tasksFile}: ${error.message}`);
    return false;
  }

  if (action !== undefined) {
    console.log(action);
  }

  return true;
}

if (require.main === module) {
  readAndDisplayAction();
  const interval = setInterval(readAndDisplayAction, READ_INTERVAL_MS);
  const stop = () => clearInterval(interval);
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
}

module.exports = {
  findFirstPendingAction,
  readAndDisplayAction,
};

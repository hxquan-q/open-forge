// Copyright The Open Forge contributors.
import { ipcRenderer } from "electron";
import { bindComputerStatus } from "./computer-status-controller.js";

window.addEventListener("DOMContentLoaded", () => bindComputerStatus(document, ipcRenderer));

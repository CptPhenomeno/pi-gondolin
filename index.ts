/**
 * Gondolin Tool Routing Example
 *
 * Runs pi's built-in tools inside a local Gondolin micro-VM. The host working
 * directory is mounted at /workspace in the guest. File changes under
 * /workspace write through to the host; other guest filesystem changes are
 * isolated to the VM.
 *
 * Setup:
 *   cd packages/coding-agent/examples/extensions/gondolin
 *   npm install --ignore-scripts
 *
 * Usage:
 *   cd /path/to/project
 *   pi -e /path/to/pi/packages/coding-agent/examples/extensions/gondolin
 *
 * Requirements:
 *   - Node.js >= 23.6.0 for @earendil-works/gondolin
 *   - QEMU installed (for example, `brew install qemu` on macOS)
 */

import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";
import {
	createBashTool,
	createEditTool,
	createFindTool,
	createGrepTool,
	createLsTool,
	createReadTool,
	createWriteTool,
} from "@earendil-works/pi-coding-agent";
import { CONFIG, ensureVm, closeVm, getShellPath } from "./vm.js";
import {
	createGondolinReadOps,
	createGondolinWriteOps,
	createGondolinEditOps,
	createGondolinLsOps,
	createGondolinFindOps,
	createGondolinBashOps,
	executeGondolinGrep,
} from "./tools.js";

export default function (pi: ExtensionAPI) {
	const hostCwd = process.cwd();
	const hostRead = createReadTool(hostCwd);
	const hostWrite = createWriteTool(hostCwd);
	const hostEdit = createEditTool(hostCwd);
	const hostBash = createBashTool(hostCwd);
	const hostGrep = createGrepTool(hostCwd);
	const hostFind = createFindTool(hostCwd);
	const hostLs = createLsTool(hostCwd);

	pi.on("session_start", async (_event, ctx) => {
		await ensureVm(ctx);
	});

	pi.on("session_shutdown", async (_event, ctx) => {
		await closeVm(ctx);
	});

	pi.registerCommand("gondolin", {
		description: "Show Gondolin VM status",
		handler: async (_args, ctx) => {
			const activeVm = await ensureVm(ctx);
			ctx.ui.notify(
				[
					`Gondolin VM: ${activeVm.id}`,
					`Host workspace: ${hostCwd}`,
					`Guest workspace: ${CONFIG.VM.GUEST_WORKSPACE}`,
					`Shell: ${getShellPath()}`,
				].join("\n"),
				"info",
			);
		},
	});

	pi.registerTool({
		...hostRead,
		async execute(id, params, signal, onUpdate, ctx) {
			const activeVm = await ensureVm(ctx);
			const tool = createReadTool(CONFIG.VM.GUEST_WORKSPACE, {
				operations: createGondolinReadOps(activeVm, hostCwd),
			});
			return tool.execute(id, params, signal, onUpdate);
		},
	});

	pi.registerTool({
		...hostWrite,
		async execute(id, params, signal, onUpdate, ctx) {
			const activeVm = await ensureVm(ctx);
			const tool = createWriteTool(CONFIG.VM.GUEST_WORKSPACE, {
				operations: createGondolinWriteOps(activeVm, hostCwd),
			});
			return tool.execute(id, params, signal, onUpdate);
		},
	});

	pi.registerTool({
		...hostEdit,
		async execute(id, params, signal, onUpdate, ctx) {
			const activeVm = await ensureVm(ctx);
			const tool = createEditTool(CONFIG.VM.GUEST_WORKSPACE, {
				operations: createGondolinEditOps(activeVm, hostCwd),
			});
			return tool.execute(id, params, signal, onUpdate);
		},
	});

	pi.registerTool({
		...hostBash,
		async execute(id, params, signal, onUpdate, ctx) {
			const activeVm = await ensureVm(ctx);
			const tool = createBashTool(CONFIG.VM.GUEST_WORKSPACE, {
				operations: createGondolinBashOps(activeVm, hostCwd, getShellPath()),
			});
			return tool.execute(id, params, signal, onUpdate);
		},
	});

	pi.registerTool({
		...hostLs,
		async execute(id, params, signal, onUpdate, ctx) {
			const activeVm = await ensureVm(ctx);
			const tool = createLsTool(CONFIG.VM.GUEST_WORKSPACE, {
				operations: createGondolinLsOps(activeVm, hostCwd),
			});
			return tool.execute(id, params, signal, onUpdate);
		},
	});

	pi.registerTool({
		...hostFind,
		async execute(id, params, signal, onUpdate, ctx) {
			const activeVm = await ensureVm(ctx);
			const tool = createFindTool(CONFIG.VM.GUEST_WORKSPACE, {
				operations: createGondolinFindOps(activeVm, hostCwd),
			});
			return tool.execute(id, params, signal, onUpdate);
		},
	});

	pi.registerTool({
		...hostGrep,
		async execute(_id, params, signal, _onUpdate, ctx) {
			const activeVm = await ensureVm(ctx);
			return executeGondolinGrep(activeVm, hostCwd, params, signal);
		},
	});

	pi.on("user_bash", async (_event, ctx) => {
		const activeVm = await ensureVm(ctx);
		return { operations: createGondolinBashOps(activeVm, hostCwd, getShellPath()) };
	});

	pi.on("before_agent_start", async (event, ctx) => {
		await ensureVm(ctx);
		const hostLine = `Current working directory: ${hostCwd}`;
		const guestLine = `Current working directory: ${CONFIG.VM.GUEST_WORKSPACE} (Gondolin VM; host workspace mounted from ${hostCwd})`;
		const systemPrompt = event.systemPrompt.includes(hostLine)
			? event.systemPrompt.replace(hostLine, guestLine)
			: `${event.systemPrompt}\n\n${guestLine}`;
		return { systemPrompt };
	});
}

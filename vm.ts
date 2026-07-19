import path from "node:path";
import { promises as fs } from "node:fs";
import { RealFSProvider, ReadonlyProvider, VM } from "@earendil-works/gondolin";
import type { ExtensionContext } from "@earendil-works/pi-coding-agent";

export const CONFIG = {
	VM: {
		GUEST_WORKSPACE: "/workspace",
		GUEST_PI_DOCS: "/pi-docs",
	},
	TOOLS: {
		GREP: {
			DEFAULT_LIMIT: 100,
		},
	},
} as const;

export interface GondolinConfig {
	piDocsPath: string;
}

let vm: VM | undefined;
let vmStarting: Promise<VM> | undefined;
let shellPath = "/bin/sh";
let piDocsPath: string | null = null;

export { piDocsPath };

async function loadConfig(): Promise<GondolinConfig> {
	try {
		const configPath = path.join(__dirname, "config.json");
		const content = await fs.readFile(configPath, "utf8");
		const config = JSON.parse(content) as GondolinConfig;
		if (!config.piDocsPath) {
			throw new Error("piDocsPath is required in configuration file");
		}
		return config;
	} catch (error) {
		if (error instanceof Error && error.message.includes("piDocsPath is required")) {
			throw error;
		}
		throw new Error("Invalid or missing configuration file: piDocsPath is required");
	}
}

export async function startVm(ctx?: ExtensionContext): Promise<VM> {
	ctx?.ui.setStatus("gondolin", ctx.ui.theme.fg("accent", `Gondolin: starting ${CONFIG.VM.GUEST_WORKSPACE}`));
	const config = await loadConfig();
	
	if (!path.isAbsolute(config.piDocsPath)) {
		throw new Error(`piDocsPath must be an absolute path: ${config.piDocsPath}`);
	}
	
	try {
		await fs.access(config.piDocsPath, fs.constants.R_OK);
	} catch {
		throw new Error(`PI documentation path not readable: ${config.piDocsPath}`);
	}
	
	piDocsPath = config.piDocsPath;
	
	const mounts = {
		[CONFIG.VM.GUEST_WORKSPACE]: new RealFSProvider(process.cwd()),
		[CONFIG.VM.GUEST_PI_DOCS]: new ReadonlyProvider(new RealFSProvider(config.piDocsPath)),
	};
	
	const created = await VM.create({
		sessionLabel: `pi ${path.basename(process.cwd())}`,
		vfs: { mounts },
	});
	const bashProbe = await created.exec(["/bin/sh", "-lc", "command -v bash || true"]);
	shellPath = bashProbe.stdout.trim() || "/bin/sh";
	vm = created;
	ctx?.ui.setStatus(
		"gondolin",
		ctx.ui.theme.fg("accent", `Gondolin: ${created.id.slice(0, 8)} (${CONFIG.VM.GUEST_WORKSPACE})`),
	);
	ctx?.ui.notify(`Gondolin VM ready. ${process.cwd()} is mounted at ${CONFIG.VM.GUEST_WORKSPACE}.`, "info");
	return created;
}

export async function ensureVm(ctx?: ExtensionContext): Promise<VM> {
	if (vm) return vm;
	if (!vmStarting) {
		vmStarting = startVm(ctx).finally(() => {
			vmStarting = undefined;
		});
	}
	return vmStarting;
}

export function getShellPath(): string {
	return shellPath;
}

export async function closeVm(ctx?: ExtensionContext): Promise<void> {
	const activeVm = vm;
	vm = undefined;
	vmStarting = undefined;
	shellPath = "/bin/sh";
	if (!activeVm) return;
	ctx?.ui.setStatus("gondolin", ctx.ui.theme.fg("muted", "Gondolin: stopping"));
	try {
		await activeVm.close();
	} finally {
		ctx?.ui.setStatus("gondolin", undefined);
	}
}

export function getCurrentVm(): VM | undefined {
	return vm;
}

// Re-export VM type for other modules
import type { VM as VMType } from "@earendil-works/gondolin";
export type { VMType as VM };

// Re-export VM from gondolin for tools.ts
import { VM as GondolinVM } from "@earendil-works/gondolin";
export { GondolinVM as VMInstance };

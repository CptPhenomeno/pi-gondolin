import path from "node:path";
import { promises as fs } from "node:fs";
import { RealFSProvider, ReadonlyProvider, VM } from "@earendil-works/gondolin";
import type { ExtensionContext } from "@earendil-works/pi-coding-agent";

export const CONFIG = {
	VM: {
		GUEST_WORKSPACE: "/workspace",
		GUEST_PI_DOCS: "/pi-docs",
		GUEST_PI_HOME: "/pi-home",
	},
	TOOLS: {
		GREP: {
			DEFAULT_LIMIT: 100,
		},
	},
} as const;

export interface MountConfig {
	hostPath: string;
	guestPath: string;
}

export interface GondolinConfig {
	piDocsPath: string;
	piHomePath: string;
	readOnlyMounts?: MountConfig[];
}

let vm: VM | undefined;
let vmStarting: Promise<VM> | undefined;
let shellPath = "/bin/sh";
let piDocsPath: string | null = null;
let readOnlyMounts: MountConfig[] = [];

export { piDocsPath, readOnlyMounts };

async function loadConfig(): Promise<GondolinConfig> {
	try {
		const configPath = path.join(__dirname, "config.json");
		const content = await fs.readFile(configPath, "utf8");
		const config = JSON.parse(content) as GondolinConfig;
		if (!config.piDocsPath) {
			throw new Error("piDocsPath is required in configuration file");
		}
		if (!config.piHomePath) {
			throw new Error("piHomePath is required in configuration file");
		}
		return config;
	} catch (error) {
		if (error instanceof Error && (error.message.includes("piDocsPath is required") || error.message.includes("piHomePath is required"))) {
			throw error;
		}
		throw new Error("Invalid or missing configuration file: piDocsPath and piHomePath are required");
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
	
	// Build read-only mounts array and validate
	readOnlyMounts = [];
	
	// Always add pi-docs as a read-only mount
	readOnlyMounts.push({
		hostPath: config.piDocsPath,
		guestPath: CONFIG.VM.GUEST_PI_DOCS,
	});
	
	// Always add pi-home as a read-only mount
	readOnlyMounts.push({
		hostPath: config.piHomePath,
		guestPath: CONFIG.VM.GUEST_PI_HOME,
	});
	
	// Add custom read-only mounts from config
	if (config.readOnlyMounts) {
		for (const mount of config.readOnlyMounts) {
			if (!path.isAbsolute(mount.hostPath)) {
				throw new Error(`readOnlyMounts.hostPath must be an absolute path: ${mount.hostPath}`);
			}
			try {
				await fs.access(mount.hostPath, fs.constants.R_OK);
			} catch {
				throw new Error(`Read-only mount path not readable: ${mount.hostPath}`);
			}
			readOnlyMounts.push(mount);
		}
	}
	
	// Sort by hostPath length (descending) so more specific paths are checked first
	readOnlyMounts.sort((a, b) => b.hostPath.length - a.hostPath.length);
	
	// Build VM mounts object
	const mounts: Record<string, any> = {
		[CONFIG.VM.GUEST_WORKSPACE]: new RealFSProvider(process.cwd()),
	};
	
	for (const mount of readOnlyMounts) {
		mounts[mount.guestPath] = new ReadonlyProvider(new RealFSProvider(mount.hostPath));
	}
	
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

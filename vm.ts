import path from "node:path";
import { promises as fs } from "node:fs";
import { RealFSProvider, ReadonlyProvider, VM } from "@earendil-works/gondolin";
import type { ExtensionContext } from "@earendil-works/pi-coding-agent";
import { MissingPiDocsPathError, MissingPiHomePathError, SystemPathError } from "./errors.ts";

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

// Path ai file di configurazione
const GLOBAL_CONFIG_PATH = path.join(__dirname, "config.json");
const PROJECT_CONFIG_PATH = path.join(process.cwd(), ".pi-gondolin", "config.json");

let vm: VM | undefined;
let vmStarting: Promise<VM> | undefined;
let shellPath = "/bin/sh";
let piDocsPath: string | null = null;
let readOnlyMounts: MountConfig[] = [];

export { piDocsPath, readOnlyMounts };

// Cartelle di sistema da bloccare (non permesso montare)
const SYSTEM_DIRS = new Set([
	"/bin", "/sbin", "/usr", "/etc", "/var", "/tmp", 
	"/proc", "/sys", "/dev", "/boot", "/root", 
	"/lib", "/lib64", "/run", "/snap", "/srv", 
	"/media", "/mnt"
]);

/**
 * Verifica se un path e' una cartella di sistema
 */
function isSystemPath(resolvedPath: string): boolean {
	// Normalizza il path per rimuovere trailing slash
	const normalizedPath = resolvedPath.replace(/\/$/, "");
	
	// Controlla se il path inizia con una delle cartelle di sistema
	for (const systemDir of SYSTEM_DIRS) {
		if (normalizedPath === systemDir || normalizedPath.startsWith(systemDir + "/")) {
			return true;
		}
	}
	return false;
}

/**
 * Risolve i link simbolici in un path assoluto e verifica che non sia una cartella di sistema
 * @returns il path risolto (reale)
 * @throws SystemPathError se il path risolto e' una cartella di sistema
 */
async function resolveSymlinkPath(filePath: string): Promise<string> {
	// Verifica che sia assoluto (come da requisito)
	if (!path.isAbsolute(filePath)) {
		throw new Error(`Path must be absolute: ${filePath}`);
	}
	
	let resolvedPath: string;
	try {
		// fs.realpath risolve TUTTI i link simbolici nella catena
		resolvedPath = await fs.realpath(filePath);
	} catch (error) {
		// Se il path non esiste, restituisci il path originale
		// (la validazione di esistenza avverrà dopo)
		console.warn(`⚠️  Could not resolve symlink for ${filePath}: ${(error as Error).message}`);
		resolvedPath = filePath;
	}
	
	// Verifica che il path risolto non sia una cartella di sistema
	if (isSystemPath(resolvedPath)) {
		throw new SystemPathError(resolvedPath);
	}
	
	return resolvedPath;
}

// Carica SOLO il config globale (validando piDocsPath e piHomePath)
async function loadGlobalConfig(): Promise<GondolinConfig> {
	try {
		const content = await fs.readFile(GLOBAL_CONFIG_PATH, "utf8");
		const config = JSON.parse(content) as GondolinConfig;

		if (!config.piDocsPath) {
			throw new MissingPiDocsPathError();
		}
		if (!config.piHomePath) {
			throw new MissingPiHomePathError();
		}
		return config;
	} catch (error) {
		if (error instanceof MissingPiDocsPathError || error instanceof MissingPiHomePathError) {
			throw error; // Re-throw errori specifici
		}
		throw new Error("Invalid or missing global configuration file");
	}
}

// Merge tra config globale e config di progetto
async function loadMergedConfig(): Promise<GondolinConfig> {
	// 1. Carica config globale (obbligatorio)
	const globalConfig = await loadGlobalConfig();

	// 2. Carica config di progetto (opzionale)
	let projectConfig: Partial<GondolinConfig> = {};
	try {
		const content = await fs.readFile(PROJECT_CONFIG_PATH, "utf8");
		projectConfig = JSON.parse(content) as Partial<GondolinConfig>;
	} catch (error) {
		if (error.code !== "ENOENT") {
			console.warn(`⚠️  Warning: Could not parse project config.json: ${error.message}`);
		}
	}

	// 3. VALIDA: piDocsPath/piHomePath non possono essere nel config di progetto
	if (projectConfig.piDocsPath !== undefined) {
		throw new Error(
			"❌ piDocsPath cannot be configured in project config.json. " +
			"Use the global extension config.json instead."
		);
	}
	if (projectConfig.piHomePath !== undefined) {
		throw new Error(
			"❌ piHomePath cannot be configured in project config.json. " +
			"Use the global extension config.json instead."
		);
	}

	// 4. MERGE INTELLIGENTE per readOnlyMounts (senza sort, verra' fatto in startVm)
	const allMounts = [
		...(globalConfig.readOnlyMounts || []),
		...(projectConfig.readOnlyMounts || [])
	];

	// Deduplicazione (evita mount identici)
	const seen = new Set<string>();
	const uniqueMounts: MountConfig[] = [];
	for (const mount of allMounts) {
		const key = `${mount.hostPath}:${mount.guestPath}`;
		if (!seen.has(key)) {
			seen.add(key);
			uniqueMounts.push(mount);
		}
	}

	// 5. Costruisci config finale
	const merged: GondolinConfig = {
		piDocsPath: globalConfig.piDocsPath,
		piHomePath: globalConfig.piHomePath,
		readOnlyMounts: uniqueMounts,
	};

	// 6. Applica precedenza progetto per altre proprieta'
	const { readOnlyMounts, piDocsPath, piHomePath, ...otherProjectConfig } = projectConfig;
	Object.assign(merged, otherProjectConfig);

	return merged;
}

// Funzione legacy per compatibilita' (ora usa il merge)
async function loadConfig(): Promise<GondolinConfig> {
	return loadMergedConfig();
}

export async function startVm(ctx?: ExtensionContext): Promise<VM> {
	ctx?.ui.setStatus("gondolin", ctx.ui.theme.fg("accent", `Gondolin: starting ${CONFIG.VM.GUEST_WORKSPACE}`));
	const config = await loadMergedConfig();
	
	// === Risolvi TUTTI i link simbolici PRIMA della validazione ===
	// Risolvi piDocsPath
	const resolvedPiDocsPath = await resolveSymlinkPath(config.piDocsPath);
	
	// Risolvi piHomePath
	const resolvedPiHomePath = await resolveSymlinkPath(config.piHomePath);
	
	// Risolvi tutti i readOnlyMounts
	const resolvedReadOnlyMounts = config.readOnlyMounts
		? await Promise.all(
				config.readOnlyMounts.map(async (mount) => ({
					hostPath: await resolveSymlinkPath(mount.hostPath),
					guestPath: mount.guestPath,
				}))
		  )
		: [];
	
	// Ora usa i path risolti per la validazione
	if (!path.isAbsolute(resolvedPiDocsPath)) {
		throw new Error(`piDocsPath must be an absolute path: ${resolvedPiDocsPath}`);
	}
	
	try {
		await fs.access(resolvedPiDocsPath, fs.constants.R_OK);
	} catch {
		throw new Error(`PI documentation path not readable: ${resolvedPiDocsPath}`);
	}
	
	piDocsPath = resolvedPiDocsPath;
	
	// Build read-only mounts array and validate
	readOnlyMounts = [];
	
	// Always add pi-docs as a read-only mount
	readOnlyMounts.push({
		hostPath: resolvedPiDocsPath,
		guestPath: CONFIG.VM.GUEST_PI_DOCS,
	});
	
	// Always add pi-home as a read-only mount
	readOnlyMounts.push({
		hostPath: resolvedPiHomePath,
		guestPath: CONFIG.VM.GUEST_PI_HOME,
	});
	
	// Add custom read-only mounts from config (gia' risolti)
	for (const mount of resolvedReadOnlyMounts) {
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

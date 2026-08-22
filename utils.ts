import path from "node:path";
import { CONFIG, readOnlyMounts } from "./vm.js";
import type { MountConfig } from "./vm.js";

export function stripAtPrefix(value: string): string {
	return value.startsWith("@") ? value.slice(1) : value;
}

export function toPosix(value: string): string {
	return value.split(path.sep).join(path.posix.sep);
}

export function isInsideHostPath(root: string, value: string): boolean {
	const relativePath = path.relative(root, value);
	return relativePath === "" || (!relativePath.startsWith("..") && !path.isAbsolute(relativePath));
}

export function hostPathToGuest(hostCwd: string, hostPath: string): string {
	const relativePath = path.relative(hostCwd, hostPath);
	if (!isInsideHostPath(hostCwd, hostPath)) return toPosix(hostPath);
	return relativePath ? path.posix.join(CONFIG.VM.GUEST_WORKSPACE, toPosix(relativePath)) : CONFIG.VM.GUEST_WORKSPACE;
}

export function toGuestPath(hostCwd: string, inputPath: string): string {
	const trimmed = stripAtPrefix(inputPath.trim());
	if (!trimmed) return CONFIG.VM.GUEST_WORKSPACE;
	
	const normalizedHostPath = toPosix(path.resolve(trimmed));
	
	// Check if the path matches any read-only mount (sorted by specificity)
	for (const mount of readOnlyMounts) {
		const normalizedMountPath = toPosix(path.resolve(mount.hostPath));
		if (normalizedHostPath.startsWith(normalizedMountPath)) {
			const relativePath = normalizedHostPath.slice(normalizedMountPath.length);
			return path.posix.join(mount.guestPath, relativePath);
		}
	}
	
	if (path.isAbsolute(trimmed)) {
		if (isInsideHostPath(hostCwd, trimmed)) return hostPathToGuest(hostCwd, trimmed);
		return path.posix.resolve("/", toPosix(trimmed));
	}
	return path.posix.resolve(CONFIG.VM.GUEST_WORKSPACE, toPosix(trimmed));
}

export async function walkGuestFiles(
	vm: VM,
	root: string,
	visit: (guestPath: string, relativePath: string) => Promise<boolean>,
	signal?: AbortSignal,
): Promise<boolean> {
	if (signal?.aborted) throw new Error("Operation aborted");
	const stat = await vm.fs.stat(root, { signal });
	if (!stat.isDirectory()) return visit(root, path.posix.basename(root));

	const walkDirectory = async (dir: string, relativeDir: string): Promise<boolean> => {
		if (signal?.aborted) throw new Error("Operation aborted");
		const entries = await vm.fs.listDir(dir, { signal });
		for (const entry of entries) {
			if (entry === ".git" || entry === "node_modules") continue;
			const guestPath = path.posix.join(dir, entry);
			const relativePath = relativeDir ? path.posix.join(relativeDir, entry) : entry;
			let entryStat: Awaited<ReturnType<VM["fs"]["stat"]>>;
			try {
				entryStat = await vm.fs.stat(guestPath, { signal });
			} catch {
				continue;
			}
			if (entryStat.isDirectory()) {
				if (!(await walkDirectory(guestPath, relativePath))) return false;
			} else if (!(await visit(guestPath, relativePath))) {
				return false;
			}
		}
		return true;
	};

	return walkDirectory(root, "");
}

export function matchesToolGlob(relativePath: string, pattern: string): boolean {
	const normalizedPattern = toPosix(pattern);
	if (normalizedPattern.includes("/")) {
		return (
			path.posix.matchesGlob(relativePath, normalizedPattern) ||
			path.posix.matchesGlob(relativePath, `**/${normalizedPattern}`)
		);
	}
	return path.posix.matchesGlob(path.posix.basename(relativePath), normalizedPattern);
}

export function translateCommandPaths(
	command: string,
	hostCwd: string,
	mounts: MountConfig[],
): string {
	const substitutions: Array<{ host: string; guest: string }> = [];
	for (const mount of mounts) {
		const host = toPosix(path.resolve(mount.hostPath));
		if (host) substitutions.push({ host, guest: mount.guestPath });
	}
	const hostCwdPosix = toPosix(path.resolve(hostCwd));
	substitutions.push({ host: hostCwdPosix, guest: CONFIG.VM.GUEST_WORKSPACE });
	substitutions.sort((a, b) => b.host.length - a.host.length);

	let result = command;
	for (const { host, guest } of substitutions) {
		if (!host) continue;
		const escaped = host.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
		const re = new RegExp(escaped + "(?=[/\\s\"'`;|&$()]|$)", "g");
		result = result.replace(re, guest);
	}
	return result;
}

// Re-export VM type for tools.ts
import type { VM } from "@earendil-works/gondolin";
export type { VM };

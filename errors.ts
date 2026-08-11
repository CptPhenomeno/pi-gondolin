// Custom errors for gondolin configuration validation

export class MissingPiDocsPathError extends Error {
	constructor(message: string = "piDocsPath is required in configuration file") {
		super(message);
		this.name = "MissingPiDocsPathError";
	}
}

export class MissingPiHomePathError extends Error {
	constructor(message: string = "piHomePath is required in configuration file") {
		super(message);
		this.name = "MissingPiHomePathError";
	}
}

export class SystemPathError extends Error {
	constructor(path: string, message: string = `Path resolves to a system directory which is not allowed: ${path}`) {
		super(message);
		this.name = "SystemPathError";
	}
}

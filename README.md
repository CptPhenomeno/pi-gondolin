# Gondolin Extension for PI Coding Agent

> Run PI's built-in tools inside a local Gondolin micro-VM with automatic PI documentation mounting.

## Features

### 📚 PI Documentation Mounting
- **Automatic mounting**: PI documentation is automatically mounted at `~/pi-docs` inside the VM
- **Path translation**: Host paths pointing to PI documentation are automatically translated to guest paths
- **Read-only access**: Documentation is mounted as read-only to prevent modifications

### 🏠 PI Home Mounting
- **Automatic mounting**: PI home directory (`~/.pi/agent`) is automatically mounted at `/pi-home` inside the VM
- **Path translation**: Host paths pointing to PI home are automatically translated to guest paths
- **Read-only access**: PI home is mounted as read-only to prevent modifications

### 🔧 Configuration
- **Simple setup**: Only requires specifying the absolute paths to PI documentation and home on the host
- **Validation**: Automatically validates path existence and readability
- **Error handling**: Clear error messages for missing or invalid configurations
- **Extensible**: Support for additional read-only mounts via `readOnlyMounts` array

## Quick Start

### 1. Installation

Run the installation script:

```bash
chmod +x install.sh
./install.sh
```

The script will:
1. Find the PI extensions directory (default: `~/.pi/agent/extensions/`)
2. Create the `gondolin` folder if it doesn't exist
3. Copy all necessary files
4. Create a sample `config.json` file

### 2. Configure

Edit `~/.pi/agent/extensions/gondolin/config.json` with your PI documentation and home paths:

```json
{
  "piDocsPath": "/absolute/path/to/pi-coding-agent",
  "piHomePath": "/absolute/path/to/.pi/agent"
}
```

**Important**:
- Both paths **must be absolute** (no `~` or relative paths)
- Both paths **must exist** and be readable
- Both fields are **required**

### 3. Find PI Paths

Run these commands to find your PI paths:

```bash
# Find PI home directory
ls -d ~/.pi/agent

# Find PI documentation path (with mise)
ls -d ~/.local/share/mise/installs/node/*/lib/node_modules/@earendil-works/pi-coding-agent

# Find PI documentation path (with npm global)
ls -d $(npm root -g)/@earendil-works/pi-coding-agent
```

Example output:
```
# PI home
/home/user/.pi/agent

# PI documentation
/home/user/.local/share/mise/installs/node/26.5.0/lib/node_modules/@earendil-works/pi-coding-agent
```

### 4. Use the Extension

Start PI with the Gondolin extension:

```bash
pi -e ~/.pi/agent/extensions/gondolin
```

## How It Works

### Path Translation

When PI tries to access a file using its original host path, the extension automatically translates it to the corresponding guest path:

| Host Path | Guest Path |
|-----------|------------|
| `/home/user/.local/share/.../pi-coding-agent/README.md` | `~/pi-docs/README.md` |
| `/home/user/.local/share/.../pi-coding-agent/docs/` | `~/pi-docs/docs/` |
| `/home/user/.pi/agent/config.json` | `/pi-home/config.json` |
| `/home/user/.pi/agent/extensions/` | `/pi-home/extensions/` |

### Workspace Mounting

- The host working directory is **always** mounted at `/workspace` in the VM
- File changes under `/workspace` write through to the host
- All other VM filesystem changes are isolated to the VM

### Documentation Mounting

- PI documentation is mounted at `~/pi-docs` in the VM
- PI home directory is mounted at `/pi-home` in the VM
- Both mounts are **read-only** to prevent accidental modifications
- Paths are automatically translated from host to guest

## Configuration Reference

### config.json

| Property | Type | Required | Description |
|----------|------|----------|-------------|
| `piDocsPath` | `string` | **Yes** | Absolute path to PI documentation on the host machine |
| `piHomePath` | `string` | **Yes** | Absolute path to PI home directory (typically `~/.pi/agent`) on the host machine |
| `readOnlyMounts` | `MountConfig[]` | No | Array of additional read-only mounts |

Where `MountConfig` has:

| Property | Type | Required | Description |
|----------|------|----------|-------------|
| `hostPath` | `string` | **Yes** | Absolute path on the host machine |
| `guestPath` | `string` | **Yes** | Path where it will be mounted in the guest VM |

### Example Configuration

```json
{
  "piDocsPath": "/home/user/.local/share/mise/installs/node/26.5.0/lib/node_modules/@earendil-works/pi-coding-agent",
  "piHomePath": "/home/user/.pi/agent",
  "readOnlyMounts": [
    {
      "hostPath": "/path/to/another/directory",
      "guestPath": "/custom-mount"
    }
  ]
}
```

## Error Handling

The VM will **fail to start** with a clear error message if:

- `config.json` is missing or invalid JSON
- `piDocsPath` field is missing
- `piHomePath` field is missing
- `piDocsPath` is not an absolute path
- `piHomePath` is not an absolute path
- `piDocsPath` does not exist or is not readable
- `piHomePath` does not exist or is not readable
- Any `readOnlyMounts` path does not exist or is not readable

## Requirements

- Node.js >= 23.6.0 (for `@earendil-works/gondolin`)
- QEMU installed (e.g., `brew install qemu` on macOS)

## Testing

Run the test suite to verify the extension works correctly:

```bash
chmod +x test/run_tests.sh
./test/run_tests.sh
```

## Troubleshooting

### "piDocsPath is required" or "piHomePath is required" Error
**Cause**: `config.json` is missing or doesn't contain both required fields.

**Solution**: Create or edit `config.json` with both `piDocsPath` and `piHomePath` fields.

### "piDocsPath must be an absolute path" or "piHomePath must be an absolute path" Error
**Cause**: The path uses `~` or is relative.

**Solution**: Use absolute paths. Example: `/home/user/pi-docs` instead of `~/pi-docs`, or `/home/user/.pi/agent` instead of `~/.pi/agent`.

### "PI documentation path not readable" or "PI home path not readable" Error
**Cause**: The path exists but cannot be read by the current user.

**Solution**: Ensure the path has read permissions: `chmod +r /path/to/directory`.

### "Invalid or missing configuration file" Error
**Cause**: `config.json` doesn't exist or contains invalid JSON.

**Solution**:
1. Ensure `config.json` exists in the gondolin folder
2. Validate the JSON syntax
3. Ensure it contains at least both `piDocsPath` and `piHomePath` fields

## License

MIT

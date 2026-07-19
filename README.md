# Gondolin Extension for PI Coding Agent

> Run PI's built-in tools inside a local Gondolin micro-VM with automatic PI documentation mounting.

## Features

### 📚 PI Documentation Mounting
- **Automatic mounting**: PI documentation is automatically mounted at `~/pi-docs` inside the VM
- **Path translation**: Host paths pointing to PI documentation are automatically translated to guest paths
- **Read-only access**: Documentation is mounted as read-only to prevent modifications

### 🔧 Configuration
- **Simple setup**: Only requires specifying the absolute path to PI documentation on the host
- **Validation**: Automatically validates path existence and readability
- **Error handling**: Clear error messages for missing or invalid configurations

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

Edit `~/.pi/agent/extensions/gondolin/config.json` with your PI documentation path:

```json
{
  "piDocsPath": "/absolute/path/to/pi-coding-agent"
}
```

**Important**:
- The path **must be absolute** (no `~` or relative paths)
- The path **must exist** and be readable
- This is the **only required** field

### 3. Find PI Documentation Path

Run this command to find your PI documentation path:

```bash
# With mise
ls -d ~/.local/share/mise/installs/node/*/lib/node_modules/@earendil-works/pi-coding-agent

# With npm global
ls -d $(npm root -g)/@earendil-works/pi-coding-agent
```

Example output:
```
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

### Workspace Mounting

- The host working directory is **always** mounted at `/workspace` in the VM
- File changes under `/workspace` write through to the host
- All other VM filesystem changes are isolated to the VM

### Documentation Mounting

- PI documentation is mounted at `~/pi-docs` in the VM
- The mount is **read-only** to prevent accidental modifications
- Paths are automatically translated from host to guest

## Configuration Reference

### config.json

| Property | Type | Required | Description |
|----------|------|----------|-------------|
| `piDocsPath` | `string` | **Yes** | Absolute path to PI documentation on the host machine |

### Example Configuration

```json
{
  "piDocsPath": "/home/user/.local/share/mise/installs/node/26.5.0/lib/node_modules/@earendil-works/pi-coding-agent"
}
```

## Error Handling

The VM will **fail to start** with a clear error message if:

- `config.json` is missing or invalid JSON
- `piDocsPath` field is missing
- `piDocsPath` is not an absolute path
- `piDocsPath` does not exist
- `piDocsPath` is not readable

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

### "piDocsPath is required" Error
**Cause**: `config.json` is missing or doesn't contain the `piDocsPath` field.

**Solution**: Create or edit `config.json` with the required field.

### "piDocsPath must be an absolute path" Error
**Cause**: The path uses `~` or is relative.

**Solution**: Use an absolute path. Example: `/home/user/pi-docs` instead of `~/pi-docs`.

### "PI documentation path not readable" Error
**Cause**: The path exists but cannot be read by the current user.

**Solution**: Ensure the path has read permissions: `chmod +r /path/to/directory`.

### "Invalid or missing configuration file" Error
**Cause**: `config.json` doesn't exist or contains invalid JSON.

**Solution**:
1. Ensure `config.json` exists in the gondolin folder
2. Validate the JSON syntax
3. Ensure it contains at least the `piDocsPath` field

## License

MIT

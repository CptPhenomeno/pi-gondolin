#!/bin/bash
# Gondolin Extension for PI - Installation Script
# Copies necessary files to PI extensions directory

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Required files for the extension
REQUIRED_FILES=(
  "index.ts"
  "vm.ts"
  "utils.ts"
  "tools.ts"
  "errors.ts"
  "package.json"
  "tsconfig.json"
)

# Optional files (config.json is user-specific, not copied)
OPTIONAL_FILES=(
  "README.md"
)

# Function to find PI extensions directory
find_pi_extensions_dir() {
  local pi_dir=""

  # Try standard PI config path (~/.pi/agent)
  if [ -d "$HOME/.pi/agent" ]; then
    pi_dir="$HOME/.pi/agent/extensions"
  fi
  
  echo "$pi_dir"
}

# Function to find PI home directory path
find_pi_home_path() {
  local pi_home_path=""
  
  # Try standard PI home path
  if [ -d "$HOME/.pi/agent" ]; then
    pi_home_path="$HOME/.pi/agent"
  fi
  
  echo "$pi_home_path"
}

# Function to find PI documentation path
find_pi_docs_path() {
  local pi_docs_path=""
  
  # Try standard PI documentation path
  if [ -d "$HOME/.local/share/mise/installs/node" ]; then
    # Find the latest node version
    local node_dir=$(ls -td "$HOME/.local/share/mise/installs/node/"* 2>/dev/null | head -1)
    if [ -n "$node_dir" ] && [ -d "$node_dir/lib/node_modules/@earendil-works/pi-coding-agent" ]; then
      pi_docs_path=$(readlink -f "$node_dir/lib/node_modules/@earendil-works/pi-coding-agent" 2>/dev/null || echo "$node_dir/lib/node_modules/@earendil-works/pi-coding-agent")
    fi
  fi
  
  # Also try global npm path
  if [ -z "$pi_docs_path" ] && command -v npm &>/dev/null; then
    local npm_path=$(npm root -g 2>/dev/null)
    if [ -n "$npm_path" ] && [ -d "$npm_path/@earendil-works/pi-coding-agent" ]; then
      pi_docs_path=$(readlink -f "$npm_path/@earendil-works/pi-coding-agent" 2>/dev/null || echo "$npm_path/@earendil-works/pi-coding-agent")
    fi
  fi
  
  echo "$pi_docs_path"
}

# Function to ask user for PI path
ask_pi_path() {
  read -p "Enter the full path to PI extensions directory (e.g., ~/.pi/agent/extensions): " pi_path
  
  # Append /pi-gondolin if not present
  if [[ "$pi_path" != */gondolin ]]; then
    pi_path="$pi_path/pi-gondolin"
  fi
  
  echo "$pi_path"
}

# Function to ask user for PI home path
ask_pi_home_path() {
  read -p "Enter the full path to PI home directory (e.g., ~/.pi/agent): " pi_home_path
  # Resolve symlinks to get real path
  pi_home_path=$(readlink -f "$pi_home_path" 2>/dev/null || echo "$pi_home_path")
  echo "$pi_home_path"
}

# Function to ask user for PI docs path
ask_pi_docs_path() {
  read -p "Enter the full path to PI documentation (e.g., ~/.local/share/mise/installs/node/.../pi-coding-agent): " pi_docs_path
  # Resolve symlinks to get real path
  pi_docs_path=$(readlink -f "$pi_docs_path" 2>/dev/null || echo "$pi_docs_path")
  echo "$pi_docs_path"
}

# Function to copy files
copy_files() {
  local source_dir=$(pwd)
  local target_dir=$1
  
  echo -e "${BLUE}📁 Copying files from: ${source_dir}${NC}"
  echo -e "${BLUE}📁 To: ${target_dir}${NC}\n"
  
  # Create target directory if it doesn't exist
  if [ ! -d "$target_dir" ]; then
    echo -e "${YELLOW}📦 Creating directory: ${target_dir}${NC}"
    mkdir -p "$target_dir"
  else
    echo -e "${YELLOW}📦 Directory already exists: ${target_dir}${NC}"
  fi
  
  # Copy required files
  local copied_count=0
  for file in "${REQUIRED_FILES[@]}"; do
    if [ -f "$source_dir/$file" ]; then
      cp "$source_dir/$file" "$target_dir/"
      echo -e "${GREEN}✓${NC} Copied: $file"
      copied_count=$((copied_count + 1))
    else
      echo -e "${RED}✗${NC} Not found: $file"
    fi
  done
  
  # Copy optional files
  for file in "${OPTIONAL_FILES[@]}"; do
    if [ -f "$source_dir/$file" ]; then
      cp "$source_dir/$file" "$target_dir/"
      echo -e "${GREEN}✓${NC} Copied (optional): $file"
      copied_count=$((copied_count + 1))
    fi
  done
  
  # Create empty config.json if it doesn't exist
  if [ ! -f "$target_dir/config.json" ]; then
    echo -e "${YELLOW}📝 Creating empty config.json...${NC}"
    echo '{
  "piDocsPath": "INSERT_YOUR_ABSOLUTE_PATH_HERE",
  "piHomePath": "INSERT_YOUR_PI_HOME_PATH_HERE"
}' > "$target_dir/config.json"
    echo -e "${GREEN}✓${NC} Created: config.json (edit with your actual paths)"
    copied_count=$((copied_count + 1))
  fi
  
  echo ""
  echo -e "${GREEN}✅ Copied ${copied_count} files${NC}"
}

# Function to verify installation
verify_installation() {
  local target_dir=$1
  
  echo -e "\n${BLUE}🔍 Verifying installation...${NC}"
  
  local missing_files=0
  for file in "${REQUIRED_FILES[@]}"; do
    if [ ! -f "$target_dir/$file" ]; then
      echo -e "${RED}✗${NC} Missing: $file"
      missing_files=$((missing_files + 1))
    fi
  done
  
  if [ $missing_files -eq 0 ]; then
    echo -e "${GREEN}✅ Installation completed successfully!${NC}"
    echo ""
    echo -e "${YELLOW}To use the extension:${NC}"
    echo "  1. Edit ${target_dir}/config.json with the correct PI documentation path"
    echo "  2. Start PI with: pi -e ${target_dir}"
    echo ""
    echo -e "${YELLOW}Example:${NC}"
    echo "  pi -e ${target_dir}"
  else
    echo -e "${RED}❌ Incomplete installation: ${missing_files} files missing${NC}"
    exit 1
  fi
}

# Main
main() {
  echo -e "${BLUE}========================================${NC}"
  echo -e "${BLUE}  Gondolin Extension for PI - Installer${NC}"
  echo -e "${BLUE}========================================${NC}\n"
  
  # Verify we are in the correct directory
  if [ ! -f "index.ts" ] || [ ! -f "vm.ts" ] || [ ! -f "package.json" ]; then
    echo -e "${RED}❌ Error: You are not in the Gondolin extension directory${NC}"
    echo "Run this script from the directory containing the extension files"
    exit 1
  fi
  
  # Find PI directory
  echo -e "${YELLOW}🔍 Looking for PI extensions directory...${NC}"
  PI_EXTENSIONS_DIR=$(find_pi_extensions_dir)
  
  if [ -z "$PI_EXTENSIONS_DIR" ]; then
    echo -e "${YELLOW}⚠️  Could not automatically find PI directory${NC}"
    PI_EXTENSIONS_DIR=$(ask_pi_path)
  else
    echo -e "${GREEN}✓${NC} Found directory: ${PI_EXTENSIONS_DIR}${NC}"
  fi
  
  # Ask for confirmation
  read -p "Proceed with installation in ${PI_EXTENSIONS_DIR}? [Y/n] " -n 1 -r
  echo ""
  if [[ $REPLY =~ ^[Nn]$ ]]; then
    echo -e "${YELLOW}Installation cancelled${NC}"
    exit 0
  fi

  PI_GONDOLIN_INSTALL_DIR="${PI_EXTENSIONS_DIR}/pi-gondolin"
  # Copy files
  copy_files "$PI_GONDOLIN_INSTALL_DIR"
  
  # Install dependencies
  echo -e "\n${YELLOW}📦 Installing dependencies...${NC}"
  if [ -f "$PI_GONDOLIN_INSTALL_DIR/package.json" ]; then
    cd "$PI_GONDOLIN_INSTALL_DIR"
    if npm install --ignore-scripts; then
      echo -e "${GREEN}✓${NC} Dependencies installed successfully"
    else
      echo -e "${RED}✗${NC} Failed to install dependencies"
      echo -e "${YELLOW}You may need to run 'npm install --ignore-scripts' manually in ${PI_GONDOLIN_INSTALL_DIR}${NC}"
    fi
    cd - >/dev/null
  fi
  
  # Find and configure PI home path
  echo -e "\n${YELLOW}🏠 Looking for PI home directory path...${NC}"
  PI_HOME_PATH=$(find_pi_home_path)
  
  if [ -n "$PI_HOME_PATH" ]; then
    echo -e "${GREEN}✓${NC} Found PI home at: ${PI_HOME_PATH}"
    read -p "Use this path for piHomePath in config.json? [Y/n] " -n 1 -r
    echo ""
    if [[ $REPLY =~ ^[Nn]$ ]]; then
      PI_HOME_PATH=$(ask_pi_home_path)
    fi
  else
    echo -e "${YELLOW}⚠️  Could not automatically find PI home directory path${NC}"
    PI_HOME_PATH=$(ask_pi_home_path)
  fi
  
  # Find and configure PI docs path
  echo -e "\n${YELLOW}📚 Looking for PI documentation path...${NC}"
  PI_DOCS_PATH=$(find_pi_docs_path)
  
  if [ -n "$PI_DOCS_PATH" ]; then
    echo -e "${GREEN}✓${NC} Found PI documentation at: ${PI_DOCS_PATH}"
    read -p "Use this path for piDocsPath in config.json? [Y/n] " -n 1 -r
    echo ""
    if [[ $REPLY =~ ^[Nn]$ ]]; then
      PI_DOCS_PATH=$(ask_pi_docs_path)
    fi
  else
    echo -e "${YELLOW}⚠️  Could not automatically find PI documentation path${NC}"
    PI_DOCS_PATH=$(ask_pi_docs_path)
  fi
  
  # Update config.json with both paths
  if [ -n "$PI_HOME_PATH" ] && [ -n "$PI_DOCS_PATH" ]; then
    echo -e "\n${YELLOW}📝 Updating config.json with PI paths...${NC}"
    # Ensure we use the real paths (no symlinks)
    local real_pi_home_path=$(readlink -f "$PI_HOME_PATH" 2>/dev/null || echo "$PI_HOME_PATH")
    local real_pi_docs_path=$(readlink -f "$PI_DOCS_PATH" 2>/dev/null || echo "$PI_DOCS_PATH")
    echo '{
  "piDocsPath": "'"$real_pi_docs_path"'",
  "piHomePath": "'"$real_pi_home_path"'"
}' > "$PI_GONDOLIN_INSTALL_DIR/config.json"
    echo -e "${GREEN}✓${NC} Updated config.json with piDocsPath: ${real_pi_docs_path}"
    echo -e "${GREEN}✓${NC} Updated config.json with piHomePath: ${real_pi_home_path}"
  fi
  
  # Verify
  verify_installation "$PI_GONDOLIN_INSTALL_DIR"
}

main "$@"

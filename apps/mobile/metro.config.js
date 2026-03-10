const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require("nativewind/metro");

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, "../..");

const config = getDefaultConfig(projectRoot);

// Monorepo: watch all workspace packages
config.watchFolders = [monorepoRoot];

// Exclude .trigger and .worktrees dirs — stale build artifacts crash
// Metro's file watcher on Windows (ENOENT on temp paths)
config.resolver.blockList = /\.trigger[\/\\]|\.worktrees[\/\\]/;

// Prioritize workspace node_modules, then root
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, "node_modules"),
  path.resolve(monorepoRoot, "node_modules"),
];

module.exports = withNativeWind(config, { input: "./global.css" });

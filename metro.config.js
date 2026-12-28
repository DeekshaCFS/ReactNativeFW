const {getDefaultConfig, mergeConfig} = require('@react-native/metro-config');

// Metro crawls every file under the project root. Keep build output and
// unused folders out of the crawl so the watcher and bundler stay fast.
// Patterns accept both Windows (\) and forward-slash (/) separators.
const config = {
  resolver: {
    blockList: [
      /[\\/]android[\\/]app[\\/]build[\\/].*/,
      /[\\/]android[\\/]build[\\/].*/,
      /[\\/]ios[\\/]build[\\/].*/,
      /[\\/]ios[\\/]Pods[\\/].*/,
      /[\\/]converted_assets[\\/].*/,
      // Temporary copy of the project used for checks. It gets deleted while
      // Metro is watching, which crashes the watcher on Windows.
      /(^|[\\/])\.verify([\\/]|$)/,
    ],
  },
  transformer: {
    getTransformOptions: async () => ({
      transform: {
        experimentalImportSupport: false,
        // Load modules only when first used: faster startup on the emulator.
        inlineRequires: true,
      },
    }),
  },
  maxWorkers: Math.max(2, require('os').cpus().length - 2),
};

module.exports = mergeConfig(getDefaultConfig(__dirname), config);
module.exports = {
  root: true,
  extends: '@react-native',
  rules: {
    // `void promise()` marks intentional fire-and-forget calls (SonarQube S9383).
    'no-void': ['warn', {allowAsStatement: true}],
  },
};

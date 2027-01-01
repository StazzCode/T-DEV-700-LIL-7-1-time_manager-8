export default {
  extends: ['@commitlint/config-conventional'],
  // Accept `<type>(scope): msg` (repo style) and `type(scope): msg`.
  parserPreset: {
    parserOpts: {
      headerPattern: /^<?(\w+)>?(?:\(([^)]*)\))?!?: (.+)$/,
      headerCorrespondence: ['type', 'scope', 'subject'],
    },
  },
  rules: { 'header-max-length': [2, 'always', 100] },
};

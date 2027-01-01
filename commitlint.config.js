export default {
  extends: ['@commitlint/config-conventional'],
  // Accept `<type>(scope): msg` (repo style) and `type(scope): msg`.
  parserPreset: {
    parserOpts: {
      headerPattern: /^<?(\w+)>?(?:\(([^)]*)\))?!?: (.+)$/,
      headerCorrespondence: ['type', 'scope', 'subject'],
    },
  },
  rules: {
    'header-max-length': [2, 'always', 100],
    // Warning only: earlier commits list routes and constraints on long lines.
    'body-max-line-length': [1, 'always', 100],
  },
};

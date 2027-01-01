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
    // Off: a subject may start with a proper noun (« Better Auth login », « Harvest design direction »).
    'subject-case': [0],
  },
};

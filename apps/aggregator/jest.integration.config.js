module.exports = {
  displayName: 'aggregator-integration',
  preset: 'ts-jest',
  testEnvironment: 'node',
  rootDir: '.',
  testMatch: [
    '**/test/integration/**/*.integration.spec.ts',
  ],
  moduleFileExtensions: ['js', 'json', 'ts'],
  moduleNameMapper: {
    '^@oracle-stocks/shared$': '<rootDir>/../../packages/shared/src',
    '^@oracle-stocks/shared/(.*)$': '<rootDir>/../../packages/shared/src/$1',
  },
  testTimeout: 30000,
};

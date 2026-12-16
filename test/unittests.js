'use strict';

const { test } = require('node:test');
const { rejects, deepStrictEqual } = require('node:assert');
const fsp = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const vm = require('node:vm');

const metautil = require('metautil');
const { Config } = require('../config.js');

const SERVER = { transport: 'http', address: '127.0.0.1', ports: 80 };

const createDurationContext = () =>
  vm.createContext({ duration: metautil.duration });

// Sections are created in another realm, so their prototypes differ from ours
const assertConfig = (config, expected) => {
  deepStrictEqual(structuredClone(config), expected);
};

test('Config basic loading', async () => {
  const config = await Config.create('./examples/example1');
  assertConfig(config, { server: SERVER });
});

test('Compatibility with async constructor', async () => {
  const config = await new Config('./examples/example1');
  assertConfig(config, { server: SERVER });
});

test('Server with logger', async () => {
  const context = createDurationContext();
  const config = await Config.create('./examples/example2', { context });
  assertConfig(config, {
    logger: {
      enabled: true,
      keepDays: 100,
      writeInterval: 3000,
      writeBuffer: 65536,
      toStdout: ['system', 'fatal', 'error'],
    },
    server: SERVER,
  });
});

test('Application server with test mode', async () => {
  const context = createDurationContext();
  const options = { context, mode: 'test' };
  const config = await Config.create('./examples/example3', options);
  assertConfig(config, {
    application: { name: 'Application name' },
    dependencies: {
      internal: ['fs', 'path', 'http'],
      external: ['metautil', 'metasync', 'eslint'],
    },
    gateway: { host: '10.0.0.1', port: 2000 },
    server: { ...SERVER, ports: 8080 },
    timeouts: { cache: 30000, reply: 5000, query: 3000 },
  });
});

test('Application server with debug mode', async () => {
  const context = createDurationContext();
  const options = { context, mode: 'debug' };
  const config = await Config.create('./examples/example3', options);
  assertConfig(config, {
    application: { name: 'Application name: Debug mode' },
    dependencies: {
      internal: ['fs', 'path', 'http', 'v8', 'timers'],
      external: ['metautil', 'metasync', 'eslint'],
    },
    server: SERVER,
    timeouts: { cache: 30000, reply: 5000, query: 3000 },
  });
});

test('Incorrect path error', async () => {
  await rejects(Config.create('./examples/example4'), { code: 'ENOENT' });
});

test('Specified sections filters correctly', async () => {
  const options = { names: ['application', 'gateway'] };
  const config = await Config.create('./examples/example3', options);
  assertConfig(config, { application: { name: 'Application name' } });
});

test('Specified sections with mode', async () => {
  const options = { mode: 'test', names: ['application', 'gateway'] };
  const config = await Config.create('./examples/example3', options);
  assertConfig(config, {
    application: { name: 'Application name' },
    gateway: { host: '10.0.0.1', port: 2000 },
  });
});

test('Custom context with process', async () => {
  const context = vm.createContext({ process });
  const options = { context, mode: 'test' };
  const config = await Config.create('./examples/example5', options);
  assertConfig(config, {
    application: { name: 'Application name', user: process.env.USER },
  });
});

test('Empty config directory', async () => {
  const config = await Config.create('./examples/example6');
  deepStrictEqual(config, {});
});

test('Unsupported file names are ignored', async (t) => {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), 'metaconfiguration-'));
  t.after(() => fsp.rm(dir, { recursive: true }));
  const supported = ['a.js', 'b.js', 'b.test.js'];
  const unsupported = ['.test.js', 'a..js', 'a.b.test.js', 'a.json', 'js'];
  for (const file of [...supported, ...unsupported]) {
    await fsp.writeFile(path.join(dir, file), `({ file: '${file}' });\n`);
  }

  const base = await Config.create(dir);
  assertConfig(base, { a: { file: 'a.js' }, b: { file: 'b.js' } });

  const config = await Config.create(dir, { mode: 'test' });
  assertConfig(config, { a: { file: 'a.js' }, b: { file: 'b.test.js' } });
});

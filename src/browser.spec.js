const MiniZinc = require('../dist/test-minizinc.cjs');

// Use web worker library for worker since not available on node
global.Worker = require('web-worker');
global.Blob = require('buffer').Blob;

const { commonTests } = require('./tests.cjs');

jest.setTimeout(30000);

beforeAll(async () => {
  await MiniZinc.init({
    workerURL: './dist/test-minizinc-worker.cjs',
    wasmURL: './dist/minizinc.wasm',
    dataURL: './dist/minizinc.data',
  });
});

afterAll(() => {
  MiniZinc.shutdown();
});

test('Virtual filesystem', async () => {
  const model = new MiniZinc.Model();
  model.addFile('test.mzn', 'include "foo.mzn";');
  model.addFile(
    'foo.mzn',
    `var 1..3: x;
    int: y;
    constraint x < y;`,
    false
  );
  model.addFile('data.dzn', 'y = 2;');
  const result = await model.solve();
  const x = result.solution.output.json.x;
  expect(x).toBe(1);
});

commonTests(MiniZinc);

test('Flatten to JSON FlatZinc and output model', async () => {
  const model = new MiniZinc.Model();
  model.addFile(
    'test.mzn',
    `var 1..3: x;
    constraint x > 1;
    output ["x = \\(x)"];`
  );
  const { fzn, ozn } = await model.flatten({ options: { solver: 'gecode' } });
  const flat = JSON.parse(fzn);
  expect(flat.variables).toHaveProperty('x');
  expect(flat.output).toContain('x');
  expect(typeof ozn).toBe('string');
  expect(ozn.length).toBeGreaterThan(0);
});

test('Render a solution through the output model', async () => {
  const model = new MiniZinc.Model();
  model.addFile(
    'test.mzn',
    `var 1..3: x;
    constraint x > 1;
    output ["x = \\(x)"];`
  );
  const { ozn } = await model.flatten({ options: { solver: 'gecode' } });
  const result = await MiniZinc.render({
    ozn,
    solution: 'x = 3;\n----------\n',
  });
  expect(result.status).toBe('SATISFIED');
  expect(result.solution.output.default).toBe('x = 3');
});

test('Render output sections', async () => {
  const model = new MiniZinc.Model();
  model.addFile(
    'test.mzn',
    `var 1..3: x;
    output ["x = \\(x)"];
    output :: "extra" ["double: \\(2 * x)"];`
  );
  const { ozn } = await model.flatten({ options: { solver: 'gecode' } });
  const result = await MiniZinc.render({
    ozn,
    solution: 'x = 2;\n----------\n',
  });
  expect(result.solution.output.extra).toBe('double: 4');
});

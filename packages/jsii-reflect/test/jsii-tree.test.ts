import * as childProcess from 'child_process';
import * as path from 'path';
import { promisify } from 'util';

import { fixtureDir } from './fixture';

const execFile = promisify(childProcess.execFile);

test('jsii-tree', () => expect(jsiiTree()).resolves.toMatchSnapshot());

test('jsii-tree --all', () =>
  expect(jsiiTree('--all')).resolves.toMatchSnapshot());

test('jsii-tree --types', () =>
  expect(jsiiTree('--types')).resolves.toMatchSnapshot());

test('jsii-tree --members', () =>
  expect(jsiiTree('--members')).resolves.toMatchSnapshot());

test('jsii-tree --inheritance', () =>
  expect(jsiiTree('--inheritance')).resolves.toMatchSnapshot());

test('jsii-tree --signatures', () =>
  expect(jsiiTree('--signatures')).resolves.toMatchSnapshot());

async function jsiiTree(...args: string[]) {
  // Pass the arguments directly, so paths with spaces or shell characters are not interpreted by a shell
  const { stdout, stderr } = await execFile(process.execPath, [
    ...process.execArgv,
    path.join(__dirname, '..', 'bin', 'jsii-tree'),
    ...args,
    '--no-colors',
    fixtureDir('jsii-calc'),
  ]);

  if (stderr) {
    console.error(stderr);
  }

  return stdout;
}

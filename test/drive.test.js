import test from 'node:test';
import assert from 'node:assert/strict';
import { createDrive } from '../drive.js';
import { fakeDrive } from './fake-drive.js';

const setup = () => {
  const fake = fakeDrive();
  return { fake, drive: createDrive({ getToken: async () => 'token', fetch: fake.fetch }) };
};
const project = qty => ({ title: 'x', items: [{ desc: 'a', unit: 'm', qty, rate: 10 }] });

test('a save lands in BQ TOOL / name / date and lists with its summary', async () => {
  const { fake, drive } = setup();
  await drive.save("Parit Pak Ali's", project(2), '2026-12-27');
  assert.deepEqual(fake.paths(), ["BQ TOOL/Parit Pak Ali's/2026-12-27/Parit Pak Ali's.bq.json"]);
  assert.deepEqual(await drive.list(), [{ name: "Parit Pak Ali's", count: 1, total: 20, date: '2026-12-27' }]);
});

test('same day overwrites, a new day keeps history, load returns the newest', async () => {
  const { fake, drive } = setup();
  await drive.save('A', project(1), '2026-12-27');
  await drive.save('A', project(2), '2026-12-27');
  await drive.save('A', project(3), '2026-12-28');
  assert.deepEqual(fake.paths(), ['BQ TOOL/A/2026-12-27/A.bq.json', 'BQ TOOL/A/2026-12-28/A.bq.json']);
  assert.equal((await drive.load('A')).items[0].qty, 3);
});

test('exports sit beside the project file, and two saves at once make one folder', async () => {
  const { fake, drive } = setup();
  await Promise.all([drive.save('A', project(1), '2026-12-27'), drive.upload('A', '2026-12-27', 'A.xlsx', new Blob(['PK']))]);
  assert.deepEqual(fake.paths(), ['BQ TOOL/A/2026-12-27/A.bq.json', 'BQ TOOL/A/2026-12-27/A.xlsx']);
});

test('remove trashes the project folder, and the item library round-trips', async () => {
  const { drive } = setup();
  await drive.save('A', project(1), '2026-12-27');
  await drive.remove('A');
  assert.deepEqual(await drive.list(), []);
  assert.equal(await drive.loadLibrary(), null);
  await drive.saveLibrary({ items: [], dictionary: { a: 'b' } });
  assert.deepEqual((await drive.loadLibrary()).dictionary, { a: 'b' });
  assert.deepEqual(await drive.list(), []);
});

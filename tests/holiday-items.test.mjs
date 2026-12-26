import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const directory = new URL('../assets/items/', import.meta.url);
const {items} = JSON.parse(readFileSync(new URL('catalog.json', directory), 'utf8'));
const holiday = Object.values(items).filter(item => item.season === 'christmas');

test('Broker equipment covers 67 free choices and both in-game variants', () => {
  const choices = holiday.filter(item => !item.variantOf);
  assert.equal(choices.length, 67);
  assert.equal(holiday.length, 69);
  assert.deepEqual([1, 2, 3, 4].map(tier =>
    choices.filter(item => item.item_tier === tier).length), [14, 16, 19, 18]);
  assert.equal(items[4022609210].variantOf, 155791679);
  assert.equal(items[3644184391].variantOf, 1708849286);
  for (const item of holiday) {
    assert.equal(items[item.id], item);
    assert.match(item.name, /\p{Script=Han}/u);
    assert.match(item.name_en, /^[A-Z]/);
    assert.equal(item.cost, 0);
    assert.ok(['weapon', 'vitality', 'spirit'].includes(item.item_slot_type));
    if (item.variantOf) assert.equal(item.sha256, items[item.variantOf].sha256);
  }
  assert.equal(items[2142980412].name, '聚焦透镜');
});

test('each Broker item ID resolves to its original offline icon', () => {
  assert.equal(new Set(holiday.map(item => item.sha256)).size, 67);
  for (const item of holiday) {
    const png = readFileSync(new URL(`${item.id}.png`, directory));
    assert.equal(png.toString('hex', 0, 8), '89504e470d0a1a0a');
    assert.equal(createHash('sha256').update(png).digest('hex'), item.sha256, item.class_name);
    const source = items[item.variantOf ?? item.id].class_name.slice('upgrade_'.length);
    assert.equal(item.image, `https://assets-bucket.deadlock-api.com/assets-api-res/images/items/seasonal/christmas/${source}.png`);
  }
});

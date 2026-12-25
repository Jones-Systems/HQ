import { open } from './lib-canvas.mjs';
const c = await open(process.argv[2] ?? 'review/canvas', process.argv[3] ?? 'preview-dist');
const { sel } = c;
try {
  // Control: click empty canvas after typing.
  await c.click(sel.node('item-a'));
  await c.replace('Y', '200');
  await c.p.click(700, 650);
  console.log('control, then click empty canvas: item-a', await c.frame('item-a'));
  // Reset with undo not needed. Case 1: type Y for item-a then click item-b
  await c.click(sel.node('item-a'));
  console.log('before', JSON.stringify(await c.inspector()));
  await c.replace('Y', '300');
  console.log('typed ', JSON.stringify(await c.inspector()));
  await c.click(sel.node('item-b'));
  console.log('after clicking item-b: item-a', await c.frame('item-a'), '| item-b', await c.frame('item-b'), JSON.stringify(await c.inspector()));
  // Case 2: label then another item
  await c.click(sel.node('item-a'));
  await c.replace('Frame label', 'My renamed frame');
  await c.click(sel.node('item-b'));
  console.log('label of item-a after clicking item-b:', await c.p.evaluate(`document.querySelector('[data-label-for="item-a"]')?.textContent`));
  // Case 3: item-b X=900, item-c X=900: type X for b, click c, then blur c's field
  await c.click(sel.node('item-b'));
  await c.replace('X', '1000');
  await c.click(sel.node('item-c'));
  console.log('typed X=1000 on item-b, clicked item-c: b', await c.frame('item-b'), '| c', await c.frame('item-c'), JSON.stringify(await c.inspector()));
  // user now simply tabs through / clicks in and out of the X field of item-c
  await c.click(sel.field('X')); await c.click(sel.field('Y'));
  console.log('focus X then Y on item-c without typing: c', await c.frame('item-c'), JSON.stringify(await c.inspector()));
} finally { await c.close(); }

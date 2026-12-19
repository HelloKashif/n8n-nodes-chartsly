// The node's own logic, without n8n: layer fields, modifications and the signature check.
const test = require('node:test');
const assert = require('node:assert');
const { createHmac } = require('node:crypto');
const { layerFields, modificationsOf } = require('../dist/nodes/Chartsly/layers');
const { signedBy } = require('../dist/nodes/ChartslyTrigger/ChartslyTrigger.node');

test('a text layer gets its text and color, the rest their main property', () => {
	const fields = layerFields([
		{ name: 'title', type: 'text', properties: [] },
		{ name: 'photo', type: 'image', properties: [] },
		{ name: 'badge', type: 'shape', properties: [] },
	]);
	assert.deepStrictEqual(fields.map((f) => f.id), ['title', 'title color', 'photo', 'badge']);
});

test('values become modifications', () => {
	assert.deepStrictEqual(
		modificationsOf({ title: 'Hi', 'title color': '#ff0000', photo: 'https://example.com/a.jpg', 'tag color': '#000', sales: '[["Jan", 1]]', empty: '' }),
		{ title: { text: 'Hi', color: '#ff0000' }, photo: 'https://example.com/a.jpg', tag: { color: '#000' }, sales: [['Jan', 1]] },
	);
});

test('a delivery is accepted only with the signature of its body', () => {
	const body = '{"type":"render.done"}';
	const header = 'sha256=' + createHmac('sha256', 'whsec_x').update(body).digest('hex');
	assert.strictEqual(signedBy('whsec_x', body, header), true);
	assert.strictEqual(signedBy('whsec_y', body, header), false);
	assert.strictEqual(signedBy('whsec_x', body, undefined), false);
});

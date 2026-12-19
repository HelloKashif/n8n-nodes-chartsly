import type { IDataObject, ResourceMapperField } from 'n8n-workflow';

/** A template's layer as GET /v1/templates/{id} lists it. */
export interface Layer {
	name: string;
	type: string;
	properties: string[];
}

const COLOR = ' color';

/**
 * A template's named layers as fields: each its main property (a text's text, an image's URL, a
 * chart's rows, the fill of the rest), and a text layer its color too.
 */
export function layerFields(layers: Layer[]): ResourceMapperField[] {
	return layers.flatMap((layer) => {
		const field = (id: string, displayName: string): ResourceMapperField => ({
			id,
			displayName,
			type: 'string',
			required: false,
			defaultMatch: false,
			display: true,
		});
		switch (layer.type) {
			case 'text':
				return [field(layer.name, `${layer.name} (text)`), field(`${layer.name}${COLOR}`, `${layer.name} (color)`)];
			case 'image':
				return [field(layer.name, `${layer.name} (image URL)`)];
			case 'chart':
				return [field(layer.name, `${layer.name} (chart rows, JSON)`)];
			default:
				return [field(layer.name, `${layer.name} (fill)`)];
		}
	});
}

const blank = (value: unknown) => value === undefined || value === null || value === '';

/** The fields' values as `modifications`: a bare value, or an object when a text has a color. */
export function modificationsOf(values: IDataObject): IDataObject {
	const modifications: IDataObject = {};
	for (const [id, value] of Object.entries(values)) {
		if (blank(value)) continue;
		if (id.endsWith(COLOR)) {
			const name = id.slice(0, -COLOR.length);
			if (blank(values[name])) modifications[name] = { color: value };
			continue;
		}
		let main = value;
		if (typeof value === 'string' && value.trim().startsWith('[')) {
			try {
				main = JSON.parse(value);
			} catch {
				main = value;
			}
		}
		const color = values[`${id}${COLOR}`];
		modifications[id] = blank(color) ? main : { text: main, color };
	}
	return modifications;
}

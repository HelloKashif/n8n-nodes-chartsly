import type {
	IDataObject,
	IExecuteFunctions,
	ILoadOptionsFunctions,
	INodeExecutionData,
	INodeListSearchResult,
	INodeType,
	INodeTypeDescription,
	ResourceMapperFields,
} from 'n8n-workflow';
import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';
import { chartslyRequest, everyPage } from './api';
import { layerFields, modificationsOf, type Layer } from './layers';

const picked = (kind: 'template' | 'chart', method: string) => ({
	displayName: kind === 'template' ? 'Template' : 'Chart',
	name: kind,
	type: 'resourceLocator' as const,
	default: { mode: 'list', value: '' },
	required: true,
	modes: [
		{
			displayName: 'From List',
			name: 'list',
			type: 'list' as const,
			typeOptions: { searchListMethod: method, searchable: true },
		},
		{ displayName: 'ID', name: 'id', type: 'string' as const, placeholder: 'rec_01ma74c2hdeknb5z7r61dkjeew' },
	],
});

const formats = (svg: boolean) => ({
	displayName: 'Format',
	name: 'format',
	type: 'options' as const,
	default: '',
	description: "The file type. Default: the template's own, else PNG.",
	options: [
		{ name: 'Default', value: '' },
		{ name: 'PNG', value: 'png' },
		{ name: 'JPEG', value: 'jpeg' },
		{ name: 'WebP', value: 'webp' },
		...(svg ? [{ name: 'SVG', value: 'svg' }] : []),
		{ name: 'PDF', value: 'pdf' },
	],
});

const scale = {
	displayName: 'Scale',
	name: 'scale',
	type: 'number' as const,
	default: 1,
	typeOptions: { minValue: 1, maxValue: 4 },
	description: 'Pixels of the image for each pixel of the template, 1 to 4',
};

export class Chartsly implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Chartsly',
		name: 'chartsly',
		icon: { light: 'file:chartsly.svg', dark: 'file:chartsly.dark.svg' },
		group: ['transform'],
		version: [1],
		subtitle: '={{$parameter["operation"]}}',
		description: 'Render images from templates and charts, and update the data of charts',
		defaults: { name: 'Chartsly' },
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		usableAsTool: true,
		credentials: [{ name: 'chartslyApi', required: true }],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Render', value: 'render' },
					{ name: 'Chart', value: 'chart' },
				],
				default: 'render',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['render'] } },
				options: [
					{ name: 'Render Template', value: 'renderTemplate', action: 'Render a template', description: 'Render an image from a template, with new text, images and colors in its layers' },
					{ name: 'Render Chart', value: 'renderChart', action: 'Render a chart', description: 'Render an image of a saved chart with the data it has now' },
					{ name: 'Get', value: 'get', action: 'Get a render', description: 'Get a render by its ID' },
				],
				default: 'renderTemplate',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: { show: { resource: ['chart'] } },
				options: [
					{ name: 'Update Data', value: 'updateData', action: 'Update a chart s data', description: "Replace a chart's data with CSV rows, and publish it" },
				],
				default: 'updateData',
			},
			{ ...picked('template', 'searchTemplates'), displayOptions: { show: { resource: ['render'], operation: ['renderTemplate'] } } },
			{
				displayName: 'Layers',
				name: 'layers',
				type: 'resourceMapper',
				noDataExpression: true,
				default: { mappingMode: 'defineBelow', value: null },
				required: true,
				displayOptions: { show: { resource: ['render'], operation: ['renderTemplate'] } },
				typeOptions: {
					loadOptionsDependsOn: ['template.value'],
					resourceMapper: {
						resourceMapperMethod: 'getLayers',
						mode: 'add',
						fieldWords: { singular: 'layer', plural: 'layers' },
						addAllFields: true,
						supportAutoMap: true,
						noFieldsError: 'This template has no named layers. Give a layer an API name in the editor to change it here.',
					},
				},
			},
			{ ...picked('chart', 'searchCharts'), displayOptions: { show: { operation: ['renderChart', 'updateData'] } } },
			{ ...formats(false), displayOptions: { show: { resource: ['render'], operation: ['renderTemplate'] } } },
			{ ...formats(true), displayOptions: { show: { resource: ['render'], operation: ['renderChart'] } } },
			{ ...scale, displayOptions: { show: { resource: ['render'], operation: ['renderTemplate', 'renderChart'] } } },
			{
				displayName: 'Metadata',
				name: 'metadata',
				type: 'fixedCollection',
				placeholder: 'Add Value',
				typeOptions: { multipleValues: true },
				default: {},
				description: 'Values of yours, kept on the render and sent back with it and its webhooks',
				displayOptions: { show: { resource: ['render'], operation: ['renderTemplate'] } },
				options: [
					{
						displayName: 'Value',
						name: 'values',
						values: [
							{ displayName: 'Name', name: 'name', type: 'string', default: '' },
							{ displayName: 'Value', name: 'value', type: 'string', default: '' },
						],
					},
				],
			},
			{
				displayName: 'Render ID',
				name: 'renderId',
				type: 'string',
				default: '',
				required: true,
				displayOptions: { show: { resource: ['render'], operation: ['get'] } },
			},
			{
				displayName: 'Data',
				name: 'data',
				type: 'string',
				typeOptions: { rows: 6 },
				default: '',
				required: true,
				placeholder: 'Month,Signups\nJan,12\nFeb,30',
				description: 'Comma- or tab-separated lines: the first names the columns (the labels, then one for each series), each other is a row',
				displayOptions: { show: { resource: ['chart'], operation: ['updateData'] } },
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				displayOptions: { show: { resource: ['chart'], operation: ['updateData'] } },
				options: [
					{
						displayName: 'First Line Names the Columns',
						name: 'header',
						type: 'boolean',
						default: true,
						description: 'Whether the first line names the columns',
					},
					{
						displayName: 'Publish',
						name: 'publish',
						type: 'boolean',
						default: true,
						description: 'Whether to publish the chart, so its embed and image URLs show the new data',
					},
				],
			},
		],
	};

	methods = {
		listSearch: {
			async searchTemplates(this: ILoadOptionsFunctions, filter?: string): Promise<INodeListSearchResult> {
				const items = await everyPage.call(this, '/v1/templates', filter ? { q: filter } : {});
				return { results: items.map((t) => ({ name: String(t.name), value: String(t.id) })) };
			},
			async searchCharts(this: ILoadOptionsFunctions, filter?: string): Promise<INodeListSearchResult> {
				const items = await everyPage.call(this, '/v1/charts', filter ? { q: filter } : {});
				return { results: items.map((c) => ({ name: String(c.name), value: String(c.id) })) };
			},
		},
		resourceMapping: {
			async getLayers(this: ILoadOptionsFunctions): Promise<ResourceMapperFields> {
				const template = this.getNodeParameter('template', undefined, { extractValue: true }) as string;
				if (!template) return { fields: [] };
				const answer = await chartslyRequest.call(this, 'GET', `/v1/templates/${encodeURIComponent(template)}`);
				return { fields: layerFields((answer.layers as unknown as Layer[]) ?? []) };
			},
		},
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const out: INodeExecutionData[] = [];
		for (let i = 0; i < items.length; i++) {
			try {
				out.push({ json: await run.call(this, i), pairedItem: { item: i } });
			} catch (error) {
				if (!this.continueOnFail()) throw new NodeOperationError(this.getNode(), error as Error, { itemIndex: i });
				out.push({ json: { error: (error as Error).message }, pairedItem: { item: i } });
			}
		}
		return [out];
	}
}

async function run(this: IExecuteFunctions, i: number): Promise<IDataObject> {
	const operation = this.getNodeParameter('operation', i) as string;
	const id = (name: string) => encodeURIComponent(this.getNodeParameter(name, i, '', { extractValue: true }) as string);
	const options = (body: IDataObject) => {
		const format = this.getNodeParameter('format', i, '') as string;
		const scale = this.getNodeParameter('scale', i, 1) as number;
		if (format) body.format = format;
		if (scale && scale !== 1) body.scale = scale;
		return body;
	};
	switch (operation) {
		case 'renderTemplate': {
			const layers = this.getNodeParameter('layers.value', i, {}) as IDataObject;
			const body = options({ template: decodeURIComponent(id('template')), modifications: modificationsOf(layers ?? {}) });
			const pairs = (this.getNodeParameter('metadata.values', i, []) as Array<{ name: string; value: string }>).filter((p) => p.name);
			if (pairs.length) body.metadata = Object.fromEntries(pairs.map((p) => [p.name, p.value]));
			return chartslyRequest.call(this, 'POST', '/v1/renders', body);
		}
		case 'renderChart':
			return chartslyRequest.call(this, 'POST', '/v1/renders', options({ template: decodeURIComponent(id('chart')) }));
		case 'get':
			return chartslyRequest.call(this, 'GET', `/v1/renders/${encodeURIComponent(this.getNodeParameter('renderId', i) as string)}`);
		case 'updateData': {
			const chart = id('chart');
			const opts = this.getNodeParameter('options', i, {}) as IDataObject;
			const updated = await chartslyRequest.call(this, 'PUT', `/v1/charts/${chart}/data`, {
				data: this.getNodeParameter('data', i) as string,
				header: opts.header !== false,
			});
			if (opts.publish === false) return updated;
			return chartslyRequest.call(this, 'POST', `/v1/charts/${chart}/publish`, {});
		}
	}
	throw new NodeOperationError(this.getNode(), `Unknown operation ${operation}`, { itemIndex: i });
}

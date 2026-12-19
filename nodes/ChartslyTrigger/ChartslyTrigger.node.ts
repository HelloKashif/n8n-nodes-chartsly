import { createHmac, timingSafeEqual } from 'crypto';
import type {
	IDataObject,
	IHookFunctions,
	ILoadOptionsFunctions,
	INodePropertyOptions,
	INodeType,
	INodeTypeDescription,
	IWebhookFunctions,
	IWebhookResponseData,
} from 'n8n-workflow';
import { NodeConnectionTypes } from 'n8n-workflow';
import { chartslyRequest, everyPage } from '../Chartsly/api';

/** Whether a delivery's Chartsly-Signature is the HMAC-SHA256 of its raw body with the secret. */
export function signedBy(secret: string, body: Buffer | string, header: string | undefined): boolean {
	if (!header) return false;
	const expected = Buffer.from(`sha256=${createHmac('sha256', secret).update(body).digest('hex')}`);
	const given = Buffer.from(header);
	return expected.length === given.length && timingSafeEqual(expected, given);
}

export class ChartslyTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Chartsly Trigger',
		name: 'chartslyTrigger',
		icon: { light: 'file:chartsly.svg', dark: 'file:chartsly.dark.svg' },
		group: ['trigger'],
		version: [1],
		subtitle: '={{$parameter["events"].join(", ")}}',
		description: 'Starts the workflow when a Chartsly render is done or has failed',
		defaults: { name: 'Chartsly Trigger' },
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'chartslyApi', required: true }],
		webhooks: [{ name: 'default', httpMethod: 'POST', responseMode: 'onReceived', path: 'webhook' }],
		properties: [
			{
				displayName: 'Events',
				name: 'events',
				type: 'multiOptions',
				required: true,
				default: ['render.done'],
				options: [
					{ name: 'Render Done', value: 'render.done', description: 'A render is done, with its image URL' },
					{ name: 'Render Failed', value: 'render.failed', description: 'A render has failed, with why' },
				],
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				options: [
					{
						displayName: 'Template or Chart Name or ID',
						name: 'template',
						type: 'options',
						default: '',
						description: 'Only the renders of this template or chart. Choose from the list, or specify an ID using an <a href="https://docs.n8n.io/code/expressions/">expression</a>.',
						typeOptions: { loadOptionsMethod: 'getDesigns' },
					},
				],
			},
		],
	};

	methods = {
		loadOptions: {
			async getDesigns(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
				const [templates, charts] = await Promise.all([everyPage.call(this, '/v1/templates'), everyPage.call(this, '/v1/charts')]);
				return [
					...templates.map((t) => ({ name: `${t.name} (template)`, value: String(t.id) })),
					...charts.map((c) => ({ name: `${c.name} (chart)`, value: String(c.id) })),
				];
			},
		},
	};

	webhookMethods = {
		default: {
			async checkExists(this: IHookFunctions): Promise<boolean> {
				const stored = this.getWorkflowStaticData('node');
				if (!stored.webhookId) return false;
				try {
					const hook = await chartslyRequest.call(this, 'GET', `/v1/webhooks/${stored.webhookId}`);
					return hook.url === this.getNodeWebhookUrl('default');
				} catch {
					delete stored.webhookId;
					delete stored.secret;
					return false;
				}
			},
			async create(this: IHookFunctions): Promise<boolean> {
				const body: IDataObject = {
					url: this.getNodeWebhookUrl('default'),
					events: this.getNodeParameter('events') as string[],
				};
				const template = (this.getNodeParameter('options', {}) as IDataObject).template as string | undefined;
				if (template) body.template = template;
				const hook = await chartslyRequest.call(this, 'POST', '/v1/webhooks', body);
				const stored = this.getWorkflowStaticData('node');
				stored.webhookId = hook.id;
				stored.secret = hook.secret;
				return true;
			},
			async delete(this: IHookFunctions): Promise<boolean> {
				const stored = this.getWorkflowStaticData('node');
				if (stored.webhookId) {
					try {
						await chartslyRequest.call(this, 'DELETE', `/v1/webhooks/${stored.webhookId}`);
					} catch (error) {
						this.logger.warn(`Chartsly: the webhook ${stored.webhookId} could not be deleted: ${(error as Error).message}`);
					}
				}
				delete stored.webhookId;
				delete stored.secret;
				return true;
			},
		},
	};

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		const request = this.getRequestObject() as unknown as { rawBody?: Buffer; body: IDataObject };
		const secret = this.getWorkflowStaticData('node').secret as string | undefined;
		const signature = this.getHeaderData()['chartsly-signature'] as string | undefined;
		if (secret && !signedBy(secret, request.rawBody ?? JSON.stringify(request.body), signature)) {
			const response = this.getResponseObject();
			response.status(401).send('The signature does not match.').end();
			return { noWebhookResponse: true };
		}
		const body = this.getBodyData();
		return { workflowData: [this.helpers.returnJsonArray({ event: body.type, ...(body.render as IDataObject) })] };
	}
}

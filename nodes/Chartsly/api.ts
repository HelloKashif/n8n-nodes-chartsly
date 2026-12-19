import type {
	IDataObject,
	IExecuteFunctions,
	IHookFunctions,
	IHttpRequestMethods,
	ILoadOptionsFunctions,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';

type Context = IExecuteFunctions | ILoadOptionsFunctions | IHookFunctions;

/** One call to the Chartsly API with the node's key; a refusal or a failed render says why. */
export async function chartslyRequest(
	this: Context,
	method: IHttpRequestMethods,
	path: string,
	body?: IDataObject,
	qs?: IDataObject,
): Promise<IDataObject> {
	const credentials = await this.getCredentials('chartslyApi');
	const base = String(credentials.baseUrl || 'https://chartsly.com/api').replace(/\/$/, '');
	try {
		return (await this.helpers.httpRequestWithAuthentication.call(this, 'chartslyApi', {
			method,
			url: `${base}${path}`,
			body,
			qs,
			json: true,
		})) as IDataObject;
	} catch (error) {
		const answer = (error as JsonObject).description ?? (error as JsonObject).response;
		const refusal = (answer as IDataObject | undefined)?.error as IDataObject | undefined;
		throw new NodeApiError(this.getNode(), error as JsonObject, {
			message: refusal?.message ? String(refusal.message) : undefined,
		});
	}
}

/** Every page of a list answering `{data, next}`, up to `max` items. */
export async function everyPage(this: Context, path: string, qs: IDataObject = {}, max = 500): Promise<IDataObject[]> {
	const items: IDataObject[] = [];
	let cursor: string | undefined;
	do {
		const page = await chartslyRequest.call(this, 'GET', path, undefined, cursor ? { ...qs, cursor } : qs);
		items.push(...(page.data as IDataObject[]));
		cursor = (page.next as string | null) ?? undefined;
	} while (cursor && items.length < max);
	return items;
}

import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class ChartslyApi implements ICredentialType {
	name = 'chartslyApi';

	displayName = 'Chartsly API';

	icon: Icon = { light: 'file:../nodes/Chartsly/chartsly.svg', dark: 'file:../nodes/Chartsly/chartsly.dark.svg' };

	documentationUrl = 'https://chartsly.com/docs/n8n';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			required: true,
			description: 'Make one at https://chartsly.com/app/keys. It starts with cs_.',
		},
		{
			displayName: 'API URL',
			name: 'baseUrl',
			type: 'string',
			default: 'https://chartsly.com/api',
			description: 'Leave as it is unless Chartsly told you another address',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl}}',
			url: '/v1/account',
		},
	};
}

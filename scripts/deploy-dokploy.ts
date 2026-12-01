// Sets the stack up on a Dokploy server and deploys it, through Dokploy's API
// (written against Dokploy v0.31). Running it again deploys again: it finds
// what an earlier run made and brings its settings up to date.
//
//   node --env-file=.env.dokploy scripts/deploy-dokploy.ts
//
// It reads these variables:
//   DOKPLOY_URL        the Dokploy dashboard, such as https://dokploy.example.com
//   DOKPLOY_API_KEY    made in Dokploy under Settings > API Keys
//   DOMAIN             where the web app is served over https; its DNS must
//                      already point at the server for the certificate to be issued
//   BEHIND_TLS_PROXY   optional: true when something in front of the server, such
//                      as a Cloudflare Tunnel, serves https and passes plain http
//                      on. Dokploy then routes plain http and asks for no certificate.
//   DOKPLOY_SERVER_ID  optional: the remote server to deploy to, which Dokploy
//                      Cloud requires. It is used only when the service is made.
//
// Dokploy builds from GitHub, so it deploys what has been pushed to main.

import { randomBytes } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';

const NAME = 'mesotes';
const REPOSITORY = 'https://github.com/t3stackcoder/mesotes.git';
const BRANCH = 'main';
const POLL_INTERVAL_MS = 10_000;
const DEPLOY_TIMEOUT_MS = 30 * 60_000;

type Environment = {
	environmentId: string;
	isDefault: boolean;
	compose?: { composeId: string; name: string }[];
};
type Project = { name: string; environments: Environment[] };
type Compose = { composeId: string; env: string | null; refreshToken: string | null };
type Domain = { domainId: string; host: string };
type Deployment = { deploymentId: string; status: 'running' | 'done' | 'error' | 'cancelled' };

const fail = (message: string): never => {
	console.error(message);
	process.exit(1);
};

const required = (name: string) =>
	process.env[name] || fail(`Set ${name}: see the top of scripts/deploy-dokploy.ts.`);

const dokployUrl = required('DOKPLOY_URL').replace(/\/+$/, '');
const apiKey = required('DOKPLOY_API_KEY');
const domain = required('DOMAIN');
const tlsProxySetting = process.env.BEHIND_TLS_PROXY || 'false';
if (tlsProxySetting !== 'true' && tlsProxySetting !== 'false') {
	fail('Set BEHIND_TLS_PROXY to true or false.');
}
const behindTlsProxy = tlsProxySetting === 'true';
const serverId = process.env.DOKPLOY_SERVER_ID || undefined;

/** Calls a procedure of Dokploy's API: a query with GET, a mutation with POST. */
const api = async <T>(
	method: 'GET' | 'POST',
	procedure: string,
	input: Record<string, unknown> = {}
): Promise<T> => {
	const url = new URL(`${dokployUrl}/api/${procedure}`);
	if (method === 'GET') {
		for (const [key, value] of Object.entries(input)) url.searchParams.set(key, String(value));
	}
	const response = await fetch(url, {
		method,
		headers: { 'x-api-key': apiKey, 'content-type': 'application/json' },
		body: method === 'POST' ? JSON.stringify(input) : undefined
	});
	const body = await response.text();
	if (!response.ok) fail(`Dokploy answered ${procedure} with ${response.status}: ${body}`);
	try {
		return JSON.parse(body) as T;
	} catch {
		return fail(`Dokploy's answer to ${procedure} is not JSON. Is DOKPLOY_URL the dashboard's URL?`);
	}
};

// The project, and the default environment Dokploy makes with it.
const projects = await api<Project[]>('GET', 'project.all');
const project = projects.find((candidate) => candidate.name === NAME);
let environment: Environment;
if (project) {
	environment =
		project.environments.find((candidate) => candidate.isDefault) ??
		fail(`Project ${NAME} has no default environment.`);
} else {
	({ environment } = await api<{ environment: Environment }>('POST', 'project.create', {
		name: NAME,
		description: 'github.com/t3stackcoder/mesotes'
	}));
	console.log(`Made project ${NAME}.`);
}

let composeId = environment.compose?.find((candidate) => candidate.name === NAME)?.composeId;
if (!composeId) {
	({ composeId } = await api<Compose>('POST', 'compose.create', {
		name: NAME,
		description: 'The whole stack, from compose.yaml',
		environmentId: environment.environmentId,
		composeType: 'docker-compose',
		serverId
	}));
	console.log(`Made Compose service ${NAME}.`);
}

await api('POST', 'compose.update', {
	composeId,
	sourceType: 'git',
	customGitUrl: REPOSITORY,
	customGitBranch: BRANCH,
	composePath: './compose.yaml',
	// The services get a network of their own, which Dokploy's proxy joins. On
	// the network Dokploy's services otherwise share, another project's `api`
	// could answer for this one's.
	isolatedDeployment: true
});

// Compose reads these from the .env file Dokploy writes beside compose.yaml.
// Postgres takes its password only when it first creates its data, so a
// password an earlier run chose is kept.
const compose = await api<Compose>('GET', 'compose.one', { composeId });
const env = (compose.env ?? '')
	.split('\n')
	.filter((line) => line.trim() && !line.startsWith('ORIGIN='));
if (!env.some((line) => line.startsWith('POSTGRES_PASSWORD='))) {
	env.push(`POSTGRES_PASSWORD=${randomBytes(24).toString('hex')}`);
}
env.push(`ORIGIN=https://${domain}`);
await api('POST', 'compose.saveEnvironment', {
	composeId,
	env: env.join('\n'),
	createEnvFile: true
});

const domainSettings = {
	domainType: 'compose',
	serviceName: 'web',
	host: domain,
	path: '/',
	port: 3000,
	https: !behindTlsProxy,
	certificateType: behindTlsProxy ? 'none' : 'letsencrypt'
};
const domains = await api<Domain[]>('GET', 'domain.byComposeId', { composeId });
const existingDomain = domains.find((candidate) => candidate.host === domain);
if (existingDomain) {
	await api('POST', 'domain.update', { domainId: existingDomain.domainId, ...domainSettings });
} else {
	await api('POST', 'domain.create', { composeId, ...domainSettings });
	console.log(`Added domain ${domain}.`);
}

// Dokploy queues the deployment and records it once it starts, so the one to
// watch is the first record that was not there before.
const deploymentsNow = () => api<Deployment[]>('GET', 'deployment.allByCompose', { composeId });
const earlier = new Set((await deploymentsNow()).map((deployment) => deployment.deploymentId));
await api('POST', 'compose.deploy', { composeId, title: 'scripts/deploy-dokploy.ts' });
console.log('Deploying. The first build takes several minutes.');

const deadline = Date.now() + DEPLOY_TIMEOUT_MS;
let status = 'queued';
while (status !== 'done') {
	if (status === 'error' || status === 'cancelled') {
		fail(`The deployment ended: ${status}. Its log is in Dokploy.`);
	}
	if (Date.now() > deadline) {
		const minutes = DEPLOY_TIMEOUT_MS / 60_000;
		fail(`The deployment is still ${status} after ${minutes} minutes. Follow it in Dokploy.`);
	}
	await sleep(POLL_INTERVAL_MS);
	status =
		(await deploymentsNow()).find((deployment) => !earlier.has(deployment.deploymentId))?.status ??
		'queued';
}

console.log(`Deployed to https://${domain}

To deploy every push to ${BRANCH}, add this webhook to the GitHub repository
(Settings > Webhooks, content type application/json):
  ${dokployUrl}/api/deploy/compose/${compose.refreshToken}`);

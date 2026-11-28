/**
 * Where the companion server is. Every build (release, dev and web) uses the hosted one on
 * Fly.io unless a build points elsewhere with EXPO_PUBLIC_SERVER_URL (the Docker setup points
 * at its own local server) or the user types another address in Settings.
 */
export const HOSTED_SERVER = 'https://companion-bb7ffa.fly.dev';
export const DEFAULT_SERVER = process.env.EXPO_PUBLIC_SERVER_URL || HOSTED_SERVER;

/**
 * The hosted server's access token. It only keeps out casual traffic: anything inside an app can
 * be dug out, so the server's rate limits are what really protect its keys. It's sent to the
 * hosted server only, never to an address someone typed in.
 */
const HOSTED_TOKEN = process.env.EXPO_PUBLIC_COMPANION_TOKEN || '10c2d30cae1cb7b2e74308c058fd6317293830578b9267e8';
export const tokenFor = (url: string) => (url.replace(/\/$/, '') === HOSTED_SERVER ? HOSTED_TOKEN : '');

export const isHosted = (url: string) => url.replace(/\/$/, '') === HOSTED_SERVER;

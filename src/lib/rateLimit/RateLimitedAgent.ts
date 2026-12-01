import { Agent } from "@atproto/api";
import { OAuthSession } from "@atproto/oauth-client-browser";
import { asXrpcLikeError, isNetworkError } from "./errors";
import { sleep } from "./ImportPacer";

type DidDocService = { type?: unknown; serviceEndpoint?: unknown };

const MAX_NETWORK_RETRIES = 5;
const MAX_RATE_LIMIT_WAITS = 6;
const MAX_FALLBACK_RATE_LIMIT_WAIT_MS = 15 * 60 * 1000;

export class RateLimitedAgent {
  public agent: Agent;
  private waitingForRateLimit: boolean = false;
  private oauthSession: OAuthSession;

  constructor(agent: Agent, oauthSession: OAuthSession) {
    this.agent = agent;
    this.oauthSession = oauthSession;
  }

  private async handleRateLimit(
    error: unknown,
    waitIndex: number
  ): Promise<void> {
    const headers = asXrpcLikeError(error).headers;
    // ratelimit-reset is epoch seconds. If it is missing, unparsable or already
    // past, back off exponentially instead of retrying immediately (the old
    // code computed NaN here and hammered the PDS).
    const resetSeconds = Number(headers?.["ratelimit-reset"]);
    const untilReset = Number.isFinite(resetSeconds)
      ? resetSeconds * 1000 - Date.now() + 1000
      : NaN;
    const waitTime =
      untilReset > 0
        ? untilReset
        : Math.min(60_000 * 2 ** waitIndex, MAX_FALLBACK_RATE_LIMIT_WAIT_MS);

    console.warn(
      `Bluesky rate limit hit; waiting ${Math.ceil(waitTime / 1000)}s before retrying.`
    );
    this.waitingForRateLimit = true;
    try {
      await sleep(waitTime);
    } finally {
      this.waitingForRateLimit = false;
    }
  }

  async call<T>(method: () => Promise<T>): Promise<T> {
    let networkRetries = 0;
    let rateLimitWaits = 0;
    for (;;) {
      if (this.waitingForRateLimit) {
        await sleep(1000);
        continue;
      }
      try {
        return await method();
      } catch (error) {
        if (isNetworkError(error) && networkRetries < MAX_NETWORK_RETRIES) {
          await sleep(2000 * 2 ** networkRetries++);
          continue;
        }
        if (
          asXrpcLikeError(error).status === 429 &&
          rateLimitWaits < MAX_RATE_LIMIT_WAITS
        ) {
          await this.handleRateLimit(error, rateLimitWaits++);
          continue;
        }
        throw error;
      }
    }
  }

  async uploadBlob(...args: Parameters<typeof Agent.prototype.uploadBlob>) {
    return this.call(() => this.agent.uploadBlob(...args));
  }

  async post(...args: Parameters<typeof Agent.prototype.post>) {
    return this.call(() => this.agent.post(...args));
  }

  get com() {
    return this.agent.com;
  }

  async getServiceAuth(
    ...args: Parameters<typeof Agent.prototype.com.atproto.server.getServiceAuth>
  ) {
    return this.call(() =>
      this.agent.com.atproto.server.getServiceAuth(...args)
    );
  }

  get session() {
    return { did: this.oauthSession.did };
  }

  get did() {
    return this.oauthSession.did;
  }

  async getPdsHost() {
    // Prefer the active OAuth token audience when possible, but fall back to
    // the authoritative DID doc returned by getSession().
    try {
      const { aud } = await this.oauthSession.getTokenInfo(false);
      if (typeof aud === "string" && aud.length > 0) {
        if (aud.startsWith("did:web:")) {
          return aud.replace(/^did:web:/, "");
        }
        return new URL(aud).host;
      }
    } catch {
      // Ignore and fall back to DID doc lookup below.
    }

    const { data } = await this.agent.com.atproto.server.getSession({});
    const services: unknown = data.didDoc?.service;
    const pdsService = Array.isArray(services)
      ? (services as DidDocService[]).find(
          (service) => service?.type === "AtprotoPersonalDataServer"
        )
      : undefined;
    if (
      typeof pdsService?.serviceEndpoint !== "string" ||
      !pdsService.serviceEndpoint
    ) {
      throw new Error("Unable to determine PDS host from DID document");
    }
    return new URL(pdsService.serviceEndpoint).host;
  }

  async signOut() {
    await this.oauthSession.signOut();
  }
}

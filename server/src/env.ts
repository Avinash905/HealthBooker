/** All configuration comes from environment variables, read when used so tests can change them. */
const list = (value: string | undefined) =>
  (value ?? '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);

const DEV_SECRET = 'healthbooker-local-development-secret-not-for-production';

export const env = {
  get isProduction() {
    return process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
  },
  get isTest() {
    return process.env.NODE_ENV === 'test';
  },
  get port() {
    return Number(process.env.PORT) || 5000;
  },
  get mongoUri() {
    return process.env.MONGO_URI ?? '';
  },
  get sessionSecret() {
    const secret = process.env.SESSION_SECRET ?? '';
    if (secret.length >= 32) return secret;
    // A real database means real accounts, so the public development secret is not enough.
    if (this.isProduction || this.mongoUri) {
      throw new Error('SESSION_SECRET must be set to at least 32 characters');
    }
    return DEV_SECRET;
  },
  /**
   * Which proxies may say who the caller is. Vercel and Render put one in front; elsewhere set
   * TRUST_PROXY to the number of proxies, or to their addresses.
   */
  get trustProxy(): number | string | false {
    const set = process.env.TRUST_PROXY;
    if (set) return /^\d+$/.test(set) ? Number(set) : set;
    return process.env.VERCEL || process.env.RENDER ? 1 : false;
  },
  get googleClientId() {
    return process.env.GOOGLE_CLIENT_ID ?? '';
  },
  get adminEmails() {
    return list(process.env.ADMIN_EMAILS).map((e) => e.toLowerCase());
  },
  get clientOrigins() {
    return list(process.env.CLIENT_ORIGIN);
  },
  get cloudinary() {
    const cloudName = process.env.CLOUDINARY_CLOUD_NAME ?? '';
    const apiKey = process.env.CLOUDINARY_API_KEY ?? '';
    const apiSecret = process.env.CLOUDINARY_API_SECRET ?? '';
    return cloudName && apiKey && apiSecret ? { cloudName, apiKey, apiSecret } : null;
  },
  get cronSecret() {
    return process.env.CRON_SECRET ?? '';
  },
  get rateLimitDisabled() {
    return process.env.RATE_LIMIT_DISABLED === 'true' && !this.isProduction;
  },
};

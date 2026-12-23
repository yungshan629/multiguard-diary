export interface Env {
  ASSETS: Fetcher; DB: D1Database; FILES?: R2Bucket;
  TIMEZONE: string; GEMINI_MODEL: string; GEMINI_BACKUP_MODEL?: string; GEMINI_LITE_MODEL?: string;
  APP_PASSCODE?: string; SESSION_SECRET?: string; GEMINI_API_KEY?: string;
  OTHER_AI_KEY?: string; OTHER_AI_MODEL?: string; OTHER_AI_BASE?: string; // optional: any OpenAI-style API
  GEMINI_BASE?: string; // tests only: points at a local stub
}
export class HttpError extends Error {
  status: number; code: string;
  constructor(status: number, code: string) { super(code); this.status = status; this.code = code; }
}

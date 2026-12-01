export type GeminiErrorKey = "gemini_key_invalid" | "gemini_permission" | "gemini_quota" | "gemini_busy" | "gemini_model_missing" | "gemini_bad_request" | "gemini_request_failed" | "gemini_network" | "gemini_empty_response";
export type KeyResult = { valid: true; models: string[] } | { valid: false; errorKey: GeminiErrorKey };
export type ModelResult = { ok: true } | { ok: false; errorKey: GeminiErrorKey };
export function createGeminiSetupClient(fetcher: typeof fetch, pause: (ms: number) => Promise<void>, random: () => number, withDeadline: <T>(work: (signal: AbortSignal) => Promise<T>) => Promise<T>): { validateApiKey(input: string): Promise<KeyResult>; testGeminiModel(input: string, model: string): Promise<ModelResult> };

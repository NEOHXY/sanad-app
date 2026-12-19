'use strict';
// S7 · Nebius Token Factory client (OpenAI-compatible chat completions). Server-side only (Req 8.7).
// The API key is never logged or returned in errors.

const DEFAULT_BASE_URL = 'https://api.tokenfactory.nebius.com/v1/';
const DEFAULT_MODEL = 'meta-llama/Llama-3.3-70B-Instruct';

function createNebiusClient({ apiKey, baseUrl, model, fetchImpl = globalThis.fetch } = {}) {
  const base = (baseUrl || DEFAULT_BASE_URL).replace(/\/?$/, '/');
  const modelName = model || process.env.NEBIUS_MODEL || DEFAULT_MODEL;
  const configured = Boolean(apiKey);

  async function post(body, signal) {
    const res = await fetchImpl(`${base}chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify(body),
      signal,
    });
    return res;
  }

  // Returns the assistant message content (string). Throws Error with a short, key-free message.
  async function chat(messages, { signal } = {}) {
    if (!configured) throw new Error('NEBIUS_API_KEY not set');
    const body = { model: modelName, messages, temperature: 0.2, response_format: { type: 'json_object' } };
    let res = await post(body, signal);
    if (res.status === 400 || res.status === 422) {
      // Some models reject response_format: retry once without it.
      const { response_format: _ignored, ...plain } = body;
      res = await post(plain, signal);
    }
    if (!res.ok) throw new Error(`Nebius HTTP ${res.status}`);
    const data = await res.json();
    const content = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    if (typeof content !== 'string') throw new Error('Nebius response had no message content');
    return content;
  }

  return { configured, model: modelName, baseUrl: base, chat };
}

module.exports = { createNebiusClient, DEFAULT_BASE_URL, DEFAULT_MODEL };

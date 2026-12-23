import { Buffer } from "node:buffer";
import type { Env } from "./env.ts";

// Uses R2 when a FILES bucket is bound, otherwise D1. Reads and deletes check both,
// so a bucket can be added later without moving existing files.
// Base64 text is used in D1 because blobs come back as arrays of numbers, which costs far more CPU.
const CHUNK = 900_000; // bytes; must be a multiple of 3 so chunks concatenate, and under D1's 2 MB row limit

export async function putFile(env: Env, key: string, mime: string, bytes: ArrayBuffer) {
  if (env.FILES) { await env.FILES.put(key, bytes, { httpMetadata: { contentType: mime } }); return; }
  for (let i = 0; i * CHUNK < bytes.byteLength; i++)
    await env.DB.prepare("INSERT INTO file_chunks (key, seq, data) VALUES (?, ?, ?)")
      .bind(key, i, Buffer.from(bytes, i * CHUNK, Math.min(CHUNK, bytes.byteLength - i * CHUNK)).toString("base64")).run();
}

export async function getFile(env: Env, key: string): Promise<BodyInit | null> {
  const o = await env.FILES?.get(key);
  if (o) return o.body;
  const parts: Uint8Array<ArrayBuffer>[] = [];
  for (let i = 0; ; i++) {
    const r = await env.DB.prepare("SELECT data FROM file_chunks WHERE key = ? AND seq = ?").bind(key, i).first<{ data: string }>();
    if (!r) break;
    parts.push(new Uint8Array(Buffer.from(r.data, "base64")));
  }
  return parts.length ? new Blob(parts) : null;
}

export async function deleteFile(env: Env, key: string) {
  await env.FILES?.delete(key);
  await env.DB.prepare("DELETE FROM file_chunks WHERE key = ?").bind(key).run();
}

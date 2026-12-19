/** Conversions that the protocol fixes. See `protocol/README.md` of skadi-api. */

export type Bytes = Uint8Array<ArrayBuffer>;

/** Encode text as UTF-8. */
export function utf8(text: string): Bytes {
  return new Uint8Array(new TextEncoder().encode(text));
}

/** Decode UTF-8, and fail on bytes that are not text. */
export function text(bytes: BufferSource): string {
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

/** Encode as base64url without padding. */
export function toBase64(bytes: Bytes): string {
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

/** Decode base64url without padding. */
export function fromBase64(value: string): Bytes {
  const binary = atob(value.replaceAll("-", "+").replaceAll("_", "/"));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

/** Put byte arrays one after the other. */
export function concat(...parts: Bytes[]): Bytes {
  const joined = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    joined.set(part, at);
    at += part.length;
  }
  return joined;
}

/** Return random bytes. */
export function random(length: number): Bytes {
  return crypto.getRandomValues(new Uint8Array(length));
}

/** Join the authenticated values of one message. */
export function context(...lines: (string | number)[]): Bytes {
  const values = lines.map(String);
  if (values.some((line) => line.includes("\n"))) {
    throw new Error("a context value cannot have a line break");
  }
  return utf8(values.join("\n"));
}

/** Write the lines before a value that follows them, with the line break between. */
export function prefix(...lines: (string | number)[]): Bytes {
  return concat(context(...lines), utf8("\n"));
}

export type Json = string | number | boolean | null | Json[] | { [key: string]: Json };

/** Write JSON with sorted keys and without spaces. */
export function canonical(value: Json): string {
  if (Array.isArray(value)) {
    return `[${value.map(canonical).join(",")}]`;
  }
  if (value !== null && typeof value === "object") {
    // All keys are ASCII, so the order of code units is the order of code points.
    const keys = Object.keys(value).sort();
    return `{${keys.map((key) => `${JSON.stringify(key)}:${canonical(value[key] ?? null)}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

/** Write an instant as the protocol wants it: UTC with seconds. */
export function instant(date: Date | string): string {
  return new Date(date).toISOString().replace(/\.\d+Z$/, "Z");
}

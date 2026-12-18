import { xchacha20poly1305 } from "@noble/ciphers/chacha.js";
import { hmac } from "@noble/hashes/hmac.js";
import { sha256 } from "@noble/hashes/sha2.js";
const hex = (b) =>
  Array.from(b, (v) => v.toString(16).padStart(2, "0")).join("");
const bytes = (s) =>
  Uint8Array.from(s.match(/../g) || [], (v) => parseInt(v, 16));
const encode = (s) =>
  Uint8Array.from(
    encodeURIComponent(s).replace(/%([0-9A-F]{2})/g, (_, v) =>
      String.fromCharCode(parseInt(v, 16)),
    ),
    (ch) => ch.charCodeAt(0),
  );
const decode = (b) => decodeURIComponent(hex(b).replace(/../g, "%$&"));
export function keyFor(k, id) {
  return hex(hmac(sha256, bytes(k), encode("lookup/" + id)));
}
export function lock(k, id, nonce, obj) {
  const cipher = xchacha20poly1305(bytes(k), bytes(nonce), encode(id));
  return nonce + hex(cipher.encrypt(encode(JSON.stringify(obj))));
}
export function unlock(k, id, body) {
  return JSON.parse(
    decode(
      xchacha20poly1305(bytes(k), bytes(body.slice(0, 48)), encode(id)).decrypt(
        bytes(body.slice(48)),
      ),
    ),
  );
}

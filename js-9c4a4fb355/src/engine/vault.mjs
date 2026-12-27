// 자료 암호화: AES-256-GCM, 키는 비밀번호에서 PBKDF2-SHA256 으로 만든다. 브라우저·Node 표준 WebCrypto 만 사용(새 패키지 없음).
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function keyOf(pw, salt, iterations) {
  const base = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export async function encryptJson(obj, password, { iterations = 600000 } = {}) {
  if (!password || [...password].length < 8) throw new Error('비밀번호는 8자 이상이어야 합니다');
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyOf(password, salt, iterations), enc.encode(JSON.stringify(obj))));
  return { kind: 'jeongsi-vault', v: 1, alg: 'AES-256-GCM/PBKDF2-SHA256', iterations, salt: b64(salt), iv: b64(iv), data: b64(ct) };
}
export async function decryptJson(sealed, password) {
  if (!sealed || sealed.kind !== 'jeongsi-vault') throw new Error('암호화된 자료 파일이 아닙니다');
  try {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(sealed.iv) }, await keyOf(password, unb64(sealed.salt), sealed.iterations), unb64(sealed.data));
    return JSON.parse(dec.decode(pt));
  } catch { throw new Error('비밀번호가 틀렸거나 파일이 변조되었습니다'); }
}

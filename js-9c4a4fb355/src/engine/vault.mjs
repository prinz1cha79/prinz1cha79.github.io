// 자료 암호화(2단): 임의의 256비트 자료키(DEK)로 자료를 AES-256-GCM 암호화하고(빌드마다 새 IV),
// DEK 는 비밀번호에서 PBKDF2-SHA256 으로 만든 키(KEK)로 감싸 salt·반복수와 함께 vault 에 넣는다.
// 열 때: 비밀번호 -> KEK -> DEK 풀기 -> 자료 풀기. 브라우저·Node 표준 WebCrypto 만 사용(새 패키지 없음). 옛 1단 형식(v1)도 열 수 있다.
const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function keyOf(pw, salt, iterations) {
  const base = await crypto.subtle.importKey('raw', enc.encode(String(pw).normalize('NFC')), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
const checkPw = password => {
  if (!password || [...password].length < 8) throw new Error('비밀번호는 8자 이상이어야 합니다');
  const ch = [...String(password).normalize('NFC')];
  if (/^\d+$/.test(password) || new Set(ch).size <= 4) throw new Error('비밀번호가 너무 단순합니다(숫자만, 같은 글자 반복, 글자 종류 4개 이하는 안 됩니다). 단어 4개 이상의 긴 문장을 쓰세요');
};
const dekKey = (raw, usage) => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, usage);
// 새 자료키 블록: dek(비밀, 소유자 PC 밖으로 나가면 안 됨) + 비밀번호로 감싼 사본(kdf·wrap, vault 에 들어가는 부분)
export async function createKeyBlock(password, { iterations = 600000 } = {}) {
  checkPw(password);
  const dek = crypto.getRandomValues(new Uint8Array(32)), salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const wrapped = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await keyOf(password, salt, iterations), dek));
  return { dek: b64(dek), kdf: { iterations, salt: b64(salt) }, wrap: { iv: b64(iv), data: b64(wrapped) } };
}
// 이미 있는 자료키 블록으로 자료를 암호화(비밀번호 불필요). 자료 IV 는 호출마다 새로 만든다.
export async function encryptWithKeyBlock(obj, block) {
  if (!block || !block.dek || !block.kdf || !block.wrap) throw new Error('자료키 블록 형식이 올바르지 않습니다');
  const dek = unb64(block.dek); if (dek.length !== 32) throw new Error('자료키 길이가 올바르지 않습니다');
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await dekKey(dek, ['encrypt']), enc.encode(JSON.stringify(obj))));
  return { kind: 'jeongsi-vault', v: 2, alg: 'AES-256-GCM/DEK-wrapped-by-PBKDF2-SHA256', iterations: block.kdf.iterations, salt: block.kdf.salt, wrap: { iv: block.wrap.iv, data: block.wrap.data }, iv: b64(iv), data: b64(ct) };
}
export async function encryptJson(obj, password, { iterations = 600000 } = {}) { return encryptWithKeyBlock(obj, await createKeyBlock(password, { iterations })); }
export async function decryptJson(sealed, password) {
  if (!sealed || sealed.kind !== 'jeongsi-vault') throw new Error('암호화된 자료 파일이 아닙니다');
  try {
    const kek = await keyOf(password, unb64(sealed.salt), sealed.iterations);
    let key = kek;
    if (sealed.v === 2) key = await dekKey(new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(sealed.wrap.iv) }, kek, unb64(sealed.wrap.data))), ['decrypt']);
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(sealed.iv) }, key, unb64(sealed.data));
    return JSON.parse(dec.decode(pt));
  } catch { throw new Error('비밀번호가 틀렸거나 파일이 변조되었습니다'); }
}

// 엑셀(.xlsx) 직접 읽기 — 새 패키지 없이 브라우저·Node 표준 기능(DecompressionStream)만 사용. 읽기 전용(수식은 저장된 값만).
const u16 = (d, o) => d.getUint16(o, true), u32 = (d, o) => d.getUint32(o, true);
async function inflateRaw(bytes) {
  const ds = new DecompressionStream('deflate-raw'); const w = ds.writable.getWriter(); w.write(bytes); w.close();
  return new Uint8Array(await new Response(ds.readable).arrayBuffer());
}
async function unzip(buf) {
  const b = new Uint8Array(buf), d = new DataView(b.buffer, b.byteOffset, b.byteLength); let e = -1;
  for (let i = b.length - 22; i >= Math.max(0, b.length - 66000); i--) if (u32(d, i) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('엑셀(.xlsx) 파일이 아닙니다');
  const n = u16(d, e + 10); let p = u32(d, e + 16); const files = {}, td = new TextDecoder();
  for (let i = 0; i < n; i++) {
    if (u32(d, p) !== 0x02014b50) throw new Error('엑셀(.xlsx) 파일이 손상되었습니다');
    const method = u16(d, p + 10), csz = u32(d, p + 20), nl = u16(d, p + 28), el = u16(d, p + 30), cl = u16(d, p + 32), lo = u32(d, p + 42);
    const name = td.decode(b.subarray(p + 46, p + 46 + nl)); p += 46 + nl + el + cl;
    const ln = u16(d, lo + 26), le = u16(d, lo + 28), start = lo + 30 + ln + le, data = b.subarray(start, start + csz);
    files[name] = async () => td.decode(method === 0 ? data : method === 8 ? await inflateRaw(data) : (() => { throw new Error('지원하지 않는 압축 방식'); })());
  }
  return files;
}
const unesc = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const colIdx = ref => { let n = 0; for (const ch of ref.replace(/[0-9]/g, '')) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
export async function readXlsx(buf) {
  let files; try { files = await unzip(buf); } catch (e) { if (/엑셀/.test(e.message)) throw e; throw new Error('엑셀(.xlsx) 파일이 아닙니다'); }
  if (!files['xl/workbook.xml']) throw new Error('엑셀(.xlsx) 파일이 아닙니다');
  const strs = files['xl/sharedStrings.xml'] ? [...(await files['xl/sharedStrings.xml']()).matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => unesc([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(x => x[1]).join(''))) : [];
  const wbx = await files['xl/workbook.xml'](), rels = files['xl/_rels/workbook.xml.rels'] ? await files['xl/_rels/workbook.xml.rels']() : '';
  const relMap = {}; for (const m of rels.matchAll(/<Relationship\b[^>]*>/g)) { const id = (m[0].match(/\bId="([^"]*)"/) || [])[1], t = (m[0].match(/\bTarget="([^"]*)"/) || [])[1]; if (id) relMap[id] = t; }
  const sheets = []; let k = 0;
  for (const m of wbx.matchAll(/<sheet\b[^>]*>/g)) {
    k++; const name = unesc((m[0].match(/\bname="([^"]*)"/) || [])[1] || 'sheet' + k), rid = (m[0].match(/r:id="([^"]*)"/) || [])[1];
    let target = relMap[rid] ? 'xl/' + relMap[rid].replace(/^\/?(xl\/)?/, '') : `xl/worksheets/sheet${k}.xml`;
    if (!files[target]) target = `xl/worksheets/sheet${k}.xml`; if (!files[target]) continue;
    const xml = await files[target](), rows = [];
    for (const rm of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)) {
      const rowNo = +((rm[0].match(/\br="(\d+)"/) || [])[1] || rows.length + 1), row = [];
      for (const cm of rm[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const attrs = cm[1], ref = (attrs.match(/\br="([A-Z]+\d+)"/) || [])[1], t = (attrs.match(/\bt="([^"]*)"/) || [])[1], inner = cm[2] || '';
        const v = (inner.match(/<v>([\s\S]*?)<\/v>/) || [])[1]; let val = '';
        if (t === 's') val = strs[+v] ?? ''; else if (t === 'inlineStr') val = unesc([...inner.matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map(x => x[1]).join('')); else if (t === 'str' || t === 'b' || t === 'e') val = unesc(v ?? ''); else if (v != null && v !== '') val = Number(v);
        row[ref ? colIdx(ref) : row.length] = val;
      }
      for (let i = 0; i < row.length; i++) if (row[i] === undefined) row[i] = '';
      rows[rowNo - 1] = row;
    }
    for (let i = 0; i < rows.length; i++) if (!rows[i]) rows[i] = [];
    sheets.push({ name, rows });
  }
  return { sheets };
}
// 시트 → 탭으로 나눈 글(붙여넣기와 같은 경로로 검사·반영). 빈 줄은 뺀다.
export const sheetToTsv = sheet => sheet.rows.filter(r => r.some(c => c !== '')).map(r => r.map(c => String(c ?? '').replace(/[\t\r\n]/g, ' ')).join('\t')).join('\n');

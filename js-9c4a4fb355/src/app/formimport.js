// 파일 → 일괄 입력 글. 대교협 '입력' 시트면 학년도를 화면에서 확인받는다(시트마다 안내문 학년도가 달라서).
import { readXlsx, sheetToTsv } from '../engine/xlsx.mjs'; import { daegyoToTable } from '../engine/forms.mjs';
export async function textFromFile(f, ask = m => window.confirm(m)) {
  if (!/\.xlsx$/i.test(f.name)) return f.text();
  const wb = await readXlsx(await f.arrayBuffer()), sh = wb.sheets.find(s => s.name === '입력') || wb.sheets[0], t = daegyoToTable(sh.rows);
  if (t.count > 0 && (t.noticeYear || t.years.length)) {
    if (!ask(`대교협 입력 양식으로 읽었습니다(학생 ${t.count}명).\n양식 안내문 학년도: ${t.noticeYear || '없음'} / 줄에 적힌 학년도: ${t.years.join(', ') || '없음'}\n학년도가 맞는지 확인하세요. 이대로 올릴까요?`)) throw new Error('학년도 확인에서 취소했습니다');
    return t.text;
  }
  return sheetToTsv(sh);
}

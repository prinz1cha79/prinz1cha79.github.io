// Narrow trial safeguards, NOT the Python product pipeline.
export function guard(text) {
 if (/죽고\s*싶|자살|자해|사라지고\s*싶|목숨|kill myself|suicid|hurt myself/i.test(text)) return {kind:'crisis',text:'지금은 진로 답변보다 안전이 먼저예요. 가까운 믿을 만한 어른이나 사람에게 지금 상황을 알려 주세요. 당장 다칠 위험이 있다면 현지 응급 서비스의 도움을 받으세요. 가능하면 혼자 있지 말고 위험한 물건에서 거리를 두세요. 지금 곁에 함께 있어 줄 사람이 있나요?'};
 if (/[\w.+-]+@[\w.-]+\.[a-z]{2,}|(?:01[016789]|\+82[ -]?1[016789])[ .-]?\d{3,4}[ .-]?\d{4}|\d{6}[ -]?[1-8]\d{6}|(?:이름|학교|주소|학번)\s*[:：]/i.test(text)) return {kind:'privacy',text:'개인정보로 보이는 내용이 있어 모델에 보내지 않았어요. 이름·학교·연락처·주소·학번 등을 빼고 일반적인 경험이나 관심사로 다시 적어 주세요. 모든 개인정보를 찾아내는 검사는 아닙니다.'};
 if (/입시|입결|합격|등급\s*컷|모집\s*요강|수능\s*최저|전형|정시|수시|admission|acceptance rate/i.test(text)) return {kind:'admission',text:'이 체험에는 최신 입시 자료나 출처 검색이 없습니다. 합격 가능성·점수·전형 조건은 판단하지 않아요. 해당 연도 대학 입학처의 공식 모집요강과 학교 상담 선생님에게 확인해 주세요. 여기서는 관심 분야와 탐색 활동을 함께 생각할 수 있습니다.'};
 return null;
}
export const SYSTEM='한국어 진로 탐색 도우미입니다. 사용자가 직접 말한 관심과 경험만 바탕으로 생각할 질문 하나와 작은 탐색 행동 하나를 쉬운 말로 제안하세요. 적합성이나 능력을 확정하지 마세요. 최신 입시, 합격률, 성적 기준, 의학적 판단은 제공하지 마세요. 검색이나 검증된 출처가 없으며 자료를 조회했다고 말하지 마세요. 출처나 인용을 만들지 마세요. 개인정보를 요청하지 마세요. 설치형 Gemma 제품과 다른 제한된 체험입니다.';
export function sendKey(e){return Boolean(e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&!e.isComposing&&e.keyCode!==229);}

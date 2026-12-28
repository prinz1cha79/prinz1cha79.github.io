export const sportsEvents = [
  ['jump', '제자리멀리뛰기', 'cm'],
  ['throw', '앉아메디신볼던지기', 'm'],
  ['run', '10m 왕복달리기', '초'],
  ['sit', '윗몸일으키기', '회/1분'],
];

export const sportsPoints = Array.from({ length: 20 }, (_, i) => 175 - 5 * i);

// 2027 숭실대 정시요강 29·30쪽. 각 열은 175점부터 80점까지의 원문 기록 구간.
const ranges = {
  male: [
    '280 이상|278–279|276–277|274–275|272–273|270–271|268–269|266–267|264–265|262–263|260–261|258–259|256–257|254–255|252–253|250–251|248–249|246–247|244–245|243 이하',
    '6.50 이상|6.40–6.49|6.30–6.39|6.20–6.29|6.10–6.19|6.00–6.09|5.90–5.99|5.80–5.89|5.70–5.79|5.60–5.69|5.50–5.59|5.40–5.49|5.30–5.39|5.20–5.29|5.10–5.19|5.00–5.09|4.90–4.99|4.80–4.89|4.70–4.79|4.69 이하',
    '7.70 이하|7.71–7.90|7.91–8.10|8.11–8.30|8.31–8.50|8.51–8.70|8.71–8.90|8.91–9.10|9.11–9.30|9.31–9.50|9.51–9.70|9.71–9.90|9.91–10.10|10.11–10.30|10.31–10.50|10.51–10.70|10.71–10.90|10.91–11.10|11.11–11.30|11.31 이상',
    '75 이상|73–74|71–72|69–70|67–68|65–66|63–64|61–62|59–60|57–58|55–56|53–54|51–52|49–50|47–48|45–46|43–44|41–42|39–40|38 이하',
  ],
  female: [
    '235 이상|233–234|231–232|229–230|227–228|225–226|223–224|221–222|219–220|217–218|215–216|213–214|211–212|209–210|207–208|205–206|203–204|201–202|199–200|198 이하',
    '5.00 이상|4.94–4.99|4.88–4.93|4.82–4.87|4.76–4.81|4.70–4.75|4.64–4.69|4.58–4.63|4.52–4.57|4.46–4.51|4.40–4.45|4.34–4.39|4.28–4.33|4.22–4.27|4.16–4.21|4.10–4.15|4.04–4.09|3.98–4.03|3.92–3.97|3.91 이하',
    '8.70 이하|8.71–8.90|8.91–9.10|9.11–9.30|9.31–9.50|9.51–9.70|9.71–9.90|9.91–10.10|10.11–10.30|10.31–10.50|10.51–10.70|10.71–10.90|10.91–11.10|11.11–11.30|11.31–11.50|11.51–11.70|11.71–11.90|11.91–12.10|12.11–12.30|12.31 이상',
    '70 이상|68–69|66–67|64–65|62–63|60–61|58–59|56–57|54–55|52–53|50–51|48–49|46–47|44–45|42–43|40–41|38–39|36–37|34–35|33 이하',
  ],
};

export function sportsTarget({ table, remaining, fixed = {}, target, nonPractical, year, eligibility, attendance }) {
  if (eligibility === 'no' || ['absent', 'left', 'zero'].includes(attendance)) return { status: 'blocked' };
  if (eligibility !== 'yes' || attendance !== 'normal' || year !== '2027') return { status: 'unconfirmed' };
  const eventIndex = sportsEvents.findIndex(([id]) => id === remaining);
  if (!Object.hasOwn(ranges, table) || eventIndex < 0) return { status: 'no-table' };
  const scores = sportsEvents.filter(([id]) => id !== remaining).map(([id]) => fixed[id]);
  if ([target, nonPractical, ...scores].some(v => v == null || String(v).trim() === '')) return { status: 'missing' };
  const goal = Number(target), other = Number(nonPractical);
  if (!Number.isFinite(goal) || goal < 0 || goal > 1000 ||
      !Number.isFinite(other) || other < -9 || other > 300 ||
      scores.some(v => Number(v) !== 0 && !sportsPoints.includes(Number(v)))) return { status: 'invalid' };
  const fixedTotal = scores.reduce((sum, v) => sum + Number(v), 0);
  const required = Number((goal - other - fixedTotal).toFixed(10));
  const point = sportsPoints.findLast(p => p >= required);
  if (point == null) return { status: 'impossible', required };
  return {
    status: 'ok', required, point, event: sportsEvents[eventIndex][1], unit: sportsEvents[eventIndex][2],
    range: ranges[table][eventIndex].split('|')[sportsPoints.indexOf(point)],
  };
}

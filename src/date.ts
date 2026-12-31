// Markdown の日付は世界標準時の0時として読まれるので、同じ時間帯で書き出す
const day = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat('ja-JP', {
    ...options,
    timeZone: 'UTC',
  });
  return (date: Date) => format.format(date);
};
/** 2026年12月26日 */
export const fullDate = day({ dateStyle: 'long' });
/** 12月26日 */
export const shortDate = day({ month: 'long', day: 'numeric' });

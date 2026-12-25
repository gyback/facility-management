import { formatPlainDateRange, toRanges, type PlainDate } from "@/lib/plain-date";
import { useIntl } from "react-intl";

/** Lists nights, with the ones that follow each other as one range. They must be in order. */
export function NightRanges({ nights }: { nights: readonly PlainDate[] }) {
  const intl = useIntl();
  return (
    <ul className="list-disc pl-5">
      {toRanges(nights).map(({ first, last }) => (
        <li key={first}>{formatPlainDateRange(intl, first, last)}</li>
      ))}
    </ul>
  );
}

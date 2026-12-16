import { formatIstDate, type OrderPreorderInfo } from "@onwei/core";
import { Card } from "../../../checkout/_components/parts";

/**
 * A pre-order on the account page: how it is paid, the lap discount locked in,
 * and when it should ship. No Figma frame; built in the checkout style.
 */
export function PreorderPanel({
  info,
  cancelled,
  cashOnDelivery = false,
}: {
  info: OrderPreorderInfo;
  cancelled: boolean;
  /** Cash on delivery or part payment: the rest is paid at the door. */
  cashOnDelivery?: boolean;
}) {
  return (
    <Card className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-[length:max(1.125rem,14px)] font-bold">
          Pre-order
        </h2>
        <span className="rounded-full bg-onwei-green px-3 py-0.5 font-grotesk text-[length:max(0.6875rem,10px)] uppercase">
          {cancelled
            ? "Cancelled"
            : cashOnDelivery
              ? "Pay on delivery"
              : "Paid in full"}
        </span>
      </div>
      {info.lapText ? (
        <dl className="flex flex-col gap-1.5 font-grotesk text-[length:max(0.8125rem,11px)]">
          <div className="flex justify-between gap-3">
            <dt>Lap discount locked in</dt>
            <dd>{info.lapText}</dd>
          </div>
        </dl>
      ) : null}
      {cancelled ? null : (
        <p className="font-grotesk text-[length:max(0.8125rem,11px)] leading-[1.6]">
          We&apos;ll pack it with its gifts and send it as soon as it&apos;s
          ready
          {info.expectedShipDate
            ? `, expected around ${formatIstDate(new Date(info.expectedShipDate))}`
            : ""}
          . We&apos;ll email you the tracking details when it ships.
        </p>
      )}
    </Card>
  );
}

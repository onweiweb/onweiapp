import { CheckoutShell } from "../../../checkout/_components/CheckoutShell";
import { LoadingCard, LoadingTitle } from "@/_components/LoadingBlocks";

export default function OrderLoading() {
  return (
    <CheckoutShell header="site">
      <div className="flex flex-col gap-8">
        <LoadingTitle />
        <LoadingCard squiggle lines={4} />
        <LoadingCard lines={3} />
      </div>
    </CheckoutShell>
  );
}

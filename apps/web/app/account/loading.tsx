import { CheckoutShell } from "../checkout/_components/CheckoutShell";
import { LoadingCard, LoadingTitle } from "@/_components/LoadingBlocks";

// My Account is built fresh on every visit; this shows its shape at once.
export default function AccountLoading() {
  return (
    <CheckoutShell header="site">
      <div className="flex flex-col gap-8">
        <LoadingTitle />
        <LoadingCard squiggle lines={2} className="min-h-[12rem]" />
        <LoadingCard lines={3} />
      </div>
    </CheckoutShell>
  );
}

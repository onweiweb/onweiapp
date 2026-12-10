import { CheckoutShell } from "./_components/CheckoutShell";
import { LoadingCard, LoadingTitle } from "@/_components/LoadingBlocks";

export default function CheckoutLoading() {
  return (
    <CheckoutShell>
      <div className="flex flex-col gap-8 desk:flex-row">
        <div className="flex flex-1 flex-col gap-6">
          <LoadingTitle />
          <LoadingCard squiggle lines={4} />
        </div>
        <LoadingCard lines={5} className="desk:w-[26rem]" />
      </div>
    </CheckoutShell>
  );
}

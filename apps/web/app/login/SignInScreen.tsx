import { CheckoutShell } from "../checkout/_components/CheckoutShell";
import { Card } from "../checkout/_components/parts";
import { LoginClient } from "./LoginClient";

/**
 * The sign-in box on its own page. My Account and order pages show it in
 * place when nobody is signed in, instead of redirecting to /login: a
 * redirect could be remembered by the browser from a page check made while
 * signed out, and after signing in it bounced between /login and /account
 * on an empty screen (2026-12-11).
 */
export function SignInScreen({ next }: { next: string }) {
  return (
    <CheckoutShell wide={false} header="site">
      <Card>
        <LoginClient next={next} />
      </Card>
    </CheckoutShell>
  );
}

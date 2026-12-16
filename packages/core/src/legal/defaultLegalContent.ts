// Starting text for the Privacy Policy, Terms, Warranty and Refunds pages. Staff edit every
// point from the admin (Content > Legal pages), this is only what gets
// created the first time. Text in [square brackets] is a placeholder that
// must be replaced before launch. Have a lawyer review all of it.

export type LegalSlug = "privacy" | "terms" | "warranty" | "refunds";

export interface DefaultLegalSection {
  heading: string;
  body: string;
}

export interface DefaultLegalPage {
  slug: LegalSlug;
  title: string;
  intro: string;
  sections: DefaultLegalSection[];
}

export const LEGAL_SLUGS: readonly LegalSlug[] = [
  "privacy",
  "terms",
  "warranty",
  "refunds",
];

const PRIVACY: DefaultLegalPage = {
  slug: "privacy",
  title: "Privacy Policy",
  intro:
    "This policy explains what personal information Onwei collects, why we collect it, and the choices you have. We keep it short and plain on purpose.",
  sections: [
    {
      heading: "Who we are",
      body: 'Onwei (KYROFIT PRIVATE LIMITED) sells sports and fitness accessories at onwei.in. Our registered address is Bangalore, India. In this policy, "we", "us" and "Onwei" mean that business.',
    },
    {
      heading: "What we collect",
      body: "We only collect what we need to run the site and serve you.\n- Your name, email address and phone number when you join the Insiders list or log in.\n- A one-time password (OTP) sent to your phone or email so you can log in. We do not store your OTP after it expires.\n- Delivery addresses and order details when you place an order, or when you ask us to post you something, such as your Insider card.\n- Reviews you choose to submit.\n- Basic device and usage information, such as browser type and pages visited, to keep the site working and understand what is popular.",
    },
    {
      heading: "Why we use it",
      body: "We use your information to:\n- Let you log in and manage your account.\n- Process, deliver and support your orders, returns and refunds.\n- Send you updates you asked for, such as Insiders news and launch alerts.\n- Keep the site secure and prevent misuse.\n- Improve our products and the website.\nWe do not sell your personal information.",
    },
    {
      heading: "Your consent",
      body: "When you join the Insiders list or create an account, you agree to us using your details as described here. You can withdraw that consent at any time by writing to support@onwei.in. Withdrawing consent will not affect anything we did before you withdrew, and some features may stop working.",
    },
    {
      heading: "Marketing messages",
      body: "We send marketing emails and WhatsApp messages only if you opted in. Every marketing email has an unsubscribe link, and you can reply STOP to any WhatsApp message to stop them. Order and account messages, such as OTPs and delivery updates, are not marketing and will still be sent.",
    },
    {
      heading: "Cookies",
      body: "We use two kinds of cookies.\n- Essential cookies keep you logged in, remember your bag and your cookie choice. The site needs these to work.\n- Advertising cookies, from Meta (Facebook and Instagram), help us measure our ads. They are on unless you choose Decline in the cookie bar.\nUnless you decline, Meta receives the pages and products you view on onwei.in, what you search for, add to your bag and buy, and, when you sign up, sign in, contact us or order, a scrambled (hashed) copy of your email address, phone number, name, city, state, PIN code and our customer number for you. This lets Meta tell which ads led to a visit or a sale. We send it from your browser and from our own servers. Meta cannot read your details from the hashed copy. If you decline, nothing more is sent to Meta.\nOur visitor statistics (PostHog) do not use cookies.\nYou can change your choice at any time with the link at the end of this page, or block cookies in your browser settings.",
    },
    {
      heading: "Who we share it with",
      body: "We share information only with services that help us run Onwei, and only what they need. These include:\n- Hosting and database providers.\n- Email and SMS providers that deliver our messages.\n- Payment and delivery partners, once ordering is available.\n- Meta (Facebook and Instagram), unless you decline advertising cookies, to measure our ads.\nWe may also share information if the law requires it. These providers may process data outside India.",
    },
    {
      heading: "How long we keep it",
      body: "We keep your information only as long as we need it for the purposes above, or as the law requires, for example for tax and accounting records. After that we delete it or make it anonymous.",
    },
    {
      heading: "How we protect it",
      body: "We use reasonable security measures, including encrypted connections and restricted staff access. No system is completely secure, so we cannot promise absolute security, but we take care of your information as if it were our own.",
    },
    {
      heading: "Your rights",
      body: "Under the Digital Personal Data Protection Act, 2023, you can:\n- Ask what personal information we hold about you.\n- Ask us to correct or complete it.\n- Ask us to erase it.\n- Nominate someone to exercise these rights for you.\n- Raise a complaint about how we handle your data.\nTo do any of this, email support@onwei.in. We will respond within a reasonable time.",
    },
    {
      heading: "Children",
      body: "Onwei is not meant for children under 18. We do not knowingly collect information from children. If you think a child has given us their information, email support@onwei.in and we will delete it.",
    },
    {
      heading: "Changes to this policy",
      body: "We may update this policy from time to time. When we do, we will change the date of the update on this page. If a change is important, we will tell you by email or on the site.",
    },
    {
      heading: "Contact and complaints",
      body: "Questions or complaints about your privacy? Email support@onwei.in. Our Grievance Officer's name and contact details are on our Contact page.",
    },
  ],
};

const TERMS: DefaultLegalPage = {
  slug: "terms",
  title: "Terms and Conditions",
  intro:
    "These terms apply when you visit onwei.in or buy from Onwei. By using the site you agree to them, so please read them.",
  sections: [
    {
      heading: "About these terms",
      body: "The website is run by Onwei (KYROFIT PRIVATE LIMITED), Bangalore, India. If you do not agree with these terms, please do not use the site.",
    },
    {
      heading: "Your account",
      body: "You log in with a one-time password sent to your phone or email. Keep your login details to yourself and tell us straight away at support@onwei.in if you think someone else has used your account. You must give accurate information and be at least 18 years old, or use the site with a parent or guardian.",
    },
    {
      heading: "Products and prices",
      body: "We try to show our products, photos and prices accurately. Colours may look slightly different on your screen. Prices are in Indian rupees. If we spot a pricing or stock error, we may correct it or cancel an affected order and refund you in full.",
    },
    {
      heading: "Orders and payment",
      body: "An order is confirmed only when we accept it and send you a confirmation. We may decline or cancel an order, for example if an item is out of stock or we suspect misuse. Accepted payment methods and any taxes are shown at checkout.",
    },
    {
      heading: "Pre-orders",
      body: "- The first pre-order lap (Insider week) is open to Onwei Insiders only; the laps after it are open to everyone, and Insiders get their extra discount on top. A pre-order is paid in full when you order (or, when offered at checkout, by cash on delivery or part payment), and the price, discount and any gifts are shown in your bag and at checkout before you pay.\n- The pre-order discount and gifts live when you pay are locked in for that order.\n- We ship your pre-order as soon as it is ready. The expected date shown is an estimate.\n- You can cancel a pre-order any time before it ships, from My Account or by writing to us at support@onwei.in. We refund the amount you paid online to your original payment method.",
    },
    {
      heading: "Shipping and delivery",
      body: "Delivery times shown at checkout are estimates, not guarantees. Delays caused by couriers, weather or other things outside our control are not our fault. Risk in the product passes to you when it is delivered.",
    },
    {
      heading: "Returns and refunds",
      body: "If something is wrong with your order, tell us at support@onwei.in within 10 days of delivery. To be eligible for a return, the item must be unused and in its original packaging. Once we approve a return, we refund the amount you paid to your original payment method.",
    },
    {
      heading: "Coupons and offers",
      body: "Coupons and offers have their own conditions, such as an expiry date or minimum order value. Each coupon can be used only as described, cannot be exchanged for cash, and we may withdraw an offer at any time.",
    },
    {
      heading: "Insider codes",
      body: "If you joined the Insiders list, you get a personal Insider code. It is yours alone: it only works when you are signed in with the email or phone number you joined with, and it cannot be shared, sold or exchanged for cash. The code does not expire, but the discount it gives may change over time, and some offers may not combine with it. We may withdraw a code if it is misused.",
    },
    {
      heading: "Reviews",
      body: "If you post a review, it must be honest and about a product you actually used. Do not post anything abusive, misleading or unlawful. We may remove reviews that break these rules, and by posting you let us display your review on our site.",
    },
    {
      heading: "Our content",
      body: "Everything on this site, including the Onwei name, logo, photos, text and designs, belongs to Onwei or its licensors. You may not copy or use it for commercial purposes without our written permission.",
    },
    {
      heading: "What you must not do",
      body: "Do not:\n- Use the site for anything unlawful.\n- Try to break into the site or interfere with how it works.\n- Use automated tools to collect information from it.\n- Pretend to be someone else.",
    },
    {
      heading: "Our responsibility",
      body: "We take care to keep the site available and accurate, but we provide it as it is. To the extent the law allows, Onwei is not responsible for indirect or consequential losses, and our total responsibility for any order is limited to the amount you paid for it. Nothing here limits rights you have under Indian consumer law.",
    },
    {
      heading: "Governing law",
      body: "These terms are governed by the laws of India. Courts in Bangalore will have jurisdiction over any dispute, subject to any consumer rights that allow you to bring a claim elsewhere.",
    },
    {
      heading: "Changes to these terms",
      body: "We may update these terms from time to time. The version on this page is the one that applies when you use the site.",
    },
    {
      heading: "Contact us",
      body: "Questions about these terms? Email support@onwei.in.",
    },
  ],
};

// Linked from "See what's covered" on product pages. The client's policy
// (owner, 2026-12-10); the claim form sits under it on /warranty.
const WARRANTY: DefaultLegalPage = {
  slug: "warranty",
  title: "Warranty Policy",
  intro:
    "At Onwei, we are dedicated to providing our customers with premium quality equipment and exceptional service. Our products come with a comprehensive warranty to ensure your peace of mind and satisfaction.",
  sections: [
    {
      heading: "Warranty Coverage",
      body: "We offer a standard warranty for 6 months, beginning from the date of purchase. Within this period, we cover all manufacturing defects in materials and workmanship related to the paddle's life.",
    },
    {
      heading: "What is Covered",
      body: "- Manufacturing defects in the material\n- Workmanship flaws\n- Any issues emerging from the creation process that affect the product's performance",
    },
    {
      heading: "What is Not Covered",
      body: "Our warranty does not cover damages arising from:\n- Normal wear and tear\n- Abuse or neglect\n- User modifications or unauthorized repairs\n- Natural fading of graphics over time\n- Surface texture changes due to extended use",
    },
    {
      heading: "Warranty Terms",
      body: "Onwei reserves the right to assess the condition of the paddle and determine whether the issue falls under our warranty policy.\n\nIn cases covered under our warranty, Onwei holds the discretion to either repair or replace the product.\n\nProducts that have already undergone a warranty replacement are no longer eligible for further warranty coverage.",
    },
    {
      heading: "Claim Process",
      body: "To initiate a warranty claim, please fill the form below. Our team will guide you through the steps to evaluate your claim and provide appropriate solutions.\n\nAt Onwei, your satisfaction is paramount. We are committed to ensuring that Onwei upholds its excellence. Thank you for choosing Onwei, where quality and performance go hand in hand.",
    },
  ],
};

// Consumer Protection (E-Commerce) Rules 2020: a clear cancellation, return
// and refund policy, linked from the footer (owner, 2026-12-10). Text in
// [square brackets] must be confirmed before launch.
const REFUNDS: DefaultLegalPage = {
  slug: "refunds",
  title: "Shipping, Cancellation and Refunds",
  intro:
    "How we deliver your order, how to cancel or return it, and how refunds work. Prices on the site include all taxes.",
  sections: [
    {
      heading: "Shipping and delivery",
      body: "- We deliver across India through our courier partner. Delivery charges, if any, are shown in your bag and at checkout before you pay.\n- In-stock orders are usually dispatched within 2 working days and delivered within 3 to 7 working days of dispatch, depending on your PIN code.\n- Pre-orders show their expected delivery date on the product page and at checkout. We keep you posted by email at every step.\n- You get a tracking link by email once your order ships.",
    },
    {
      heading: "Payment",
      body: "Orders are paid online at checkout (cards, UPI, net banking and wallets through Razorpay). When cash on delivery is offered, it is shown at checkout with any fee. Part payment, when offered, means you pay a small advance online to confirm the order and the rest in cash or UPI when it arrives. If the order is cancelled, or the parcel is refused at delivery and comes back to us, the advance is refunded in full to your original payment method.",
    },
    {
      heading: "Cancelling an order",
      body: "- You can cancel an order before it ships. Write to us with your order number and we cancel it and refund you in full.\n- Pre-orders can be cancelled any time before they ship, with a full refund of the amount you paid.\n- Once an order has shipped it can't be cancelled, but you can return it as described below.",
    },
    {
      heading: "Returns",
      body: "- Arrived damaged or defective? Tell us within 10 days of delivery, with your order number and a few photos, and we replace it or refund you.\n- Other returns: products marked returnable can be returned within 7 days of delivery, unused, with tags and in the original packaging. Start a return from your account, or write to us.\n- We arrange the pickup from your address.",
    },
    {
      heading: "Refunds",
      body: "Once we receive and check a returned item, or cancel an order, we refund the amount you paid to your original payment method within 5 to 7 working days. Your bank may take a few more days to show it. Free gifts that came with an order are returned with it.",
    },
    {
      heading: "Complaints",
      body: "Not happy with something? Write to us at support@onwei.in or to our Grievance Officer (details below). We acknowledge every complaint within 48 hours and resolve it within one month of receiving it.",
    },
  ],
};

export const DEFAULT_LEGAL_PAGES: readonly DefaultLegalPage[] = [
  PRIVACY,
  TERMS,
  WARRANTY,
  REFUNDS,
];

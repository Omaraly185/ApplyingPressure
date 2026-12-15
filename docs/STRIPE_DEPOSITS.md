# Stripe deposits (website side)

Written for: developers working on the website. The full description (pricing
rule, webhook, expiry, setup, env vars) is in `DEPOSITS.md` in the API repo
(`ApplyingPressure-API`).

What the booking form (`src/Pages/Monthly/MonthlySub.js`) does for deposits:

- Sends `zipcode` and `quoteMin` (the low end of the quoted price) with the
  booking to `/api/events`. The API turns `quoteMin` into the deposit amount
  (20%, $25 minimum by default).
- If the API replies with a `checkoutUrl`, the form shows "Redirecting to
  secure deposit payment..." and sends the customer to Stripe's hosted
  checkout. If there is no `checkoutUrl` (deposits off, or Stripe failed), it
  behaves as before: success message, then back to the home page.
- Stripe sends the customer back to `/Book_Now?deposit=success` or
  `?deposit=cancelled`; the form shows a matching toast. A cancelled deposit
  tells the customer to use the link in their confirmation email within the
  hour, after which the slot is released.
- A note under the form says the deposit is credited toward the final bill and
  is non-refundable.

No Stripe keys live in this repo. Card details are entered only on Stripe's
page.

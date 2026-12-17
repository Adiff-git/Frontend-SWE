export function paymentLink(session) {
  if (session?.status !== "AWAITING_PAYMENT" || !(Date.parse(session.expiresAt) > Date.now())) return null;
  try {
    const url = new URL(session.paymentUrl);
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

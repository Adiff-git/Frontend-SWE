import { IconPhone } from "@tabler/icons-react";
import { toMailtoHref, toTelHref, useStoreInfo } from "../../../hooks/useStoreInfo";
import "./CheckoutTrust.css";

export default function CheckoutTrust() {
  const { hotline, email, branches } = useStoreInfo();
  const hotlineHref = toTelHref(hotline);
  const emailHref = toMailtoHref(email);
  const openingHours = branches.find((branch) => branch?.openingHours?.trim())?.openingHours?.trim() || "";

  return (
    <section className="checkout-trust" data-node-id="299:2024">
      <div className="checkout-trust__contact">
        <IconPhone size={14} />
        <span>{openingHours ? `Hỗ trợ: ${openingHours}` : "Hỗ trợ khách hàng"}</span>
        {hotline && hotlineHref ? (
          <strong><a href={hotlineHref}>{hotline}</a></strong>
        ) : email && emailHref ? (
          <strong><a href={emailHref}>{email}</a></strong>
        ) : null}
      </div>
    </section>
  );
}

export function formatVariantDescription(options, sku) {
  return [...Object.values(options ?? {}), sku].join(" · ");
}

import {
  IconBatteryCharging, IconDeviceLaptop, IconDeviceMobile, IconDeviceMobilePlus,
  IconDeviceTablet, IconDeviceWatch, IconHeadphones, IconMouse, IconVolume,
} from "@tabler/icons-react";

// Catalog-Data/demo-bootstrap/artifacts/demo-v9/catalog/categories.json
export const laptopId = "31549723-c1a2-56a6-a1a1-64da36e16f65";
export const smartphoneId = "6d50755f-c3bd-521d-9eb8-2abaac52fdf6";
export const tabletId = "5793dbd1-a3e4-514e-bf1d-ef50a31acc04";

export const categoryIcons = {
  [laptopId]: IconDeviceLaptop,
  [smartphoneId]: IconDeviceMobile,
  [tabletId]: IconDeviceTablet,
  "05a4952a-ad71-5d91-8c5f-553bd15e61b2": IconDeviceMobilePlus,
  "71466214-4779-5c2c-94ac-8c62fd045851": IconMouse,
  "7deb1ef0-d732-58ba-8cea-43f0e1fc64c9": IconHeadphones,
  "8f58ae12-5ae5-538b-a3dd-59eb57e8b1d3": IconVolume,
  "e4307f72-4af5-51a5-ae65-65edd6f0c9dc": IconDeviceWatch,
  "f065e70e-4abe-5b7f-9112-264bd82c2930": IconBatteryCharging,
};

export function storefrontCategories(categories) {
  const parents = new Set(categories.map(category => category.parentCategoryId));
  return categories.filter(category => !parents.has(category.id));
}

import {
  IconBatteryCharging, IconDeviceLaptop, IconDeviceMobile, IconDeviceMobilePlus,
  IconDeviceTablet, IconDeviceWatch, IconHeadphones, IconMouse, IconVolume,
} from "@tabler/icons-react";

// Presentation hints only. Unknown categories use the generic icon.
export const categoryIcons = new Map([
  ["laptop", IconDeviceLaptop],
  ["smartphone", IconDeviceMobile],
  ["tablet", IconDeviceTablet],
  ["phone accessories", IconDeviceMobilePlus],
  ["computer accessories", IconMouse],
  ["headphone & earbuds", IconHeadphones],
  ["speaker", IconVolume],
  ["smartwatch", IconDeviceWatch],
  ["charger & power bank", IconBatteryCharging],
]);

export function storefrontCategories(categories) {
  const parents = new Set(categories.map(category => category.parentCategoryId));
  return categories.filter(category => !parents.has(category.id));
}

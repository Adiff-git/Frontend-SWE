export function countCodePoints(value) {
  return [...value].length;
}

export function countStringCodePoints(value) {
  return typeof value === 'string' ? countCodePoints(value) : 0;
}

export const brands = [{ id: 'new-apple', name: 'Apple' }, { id: 'new-dell', name: 'Dell' }];
export const screenSpec = {
  key: 'display_diagonal', type: 'quantity', operators: ['gte', 'lte', 'between'],
  unit: 'inch', minValue: 10.1, maxValue: 17.3,
};
export const laptopFilters = {
  brands: [brands[1]],
  priceRange: { min: 2000000, max: 11000000, currency: 'VND' },
  specifications: [
    { ...screenSpec, key: 'physical_ram', minValue: 1, maxValue: 32, unit: 'GB' },
    screenSpec,
    { key: 'cpu_family', type: 'text', operators: ['eq'], values: ['Ryzen 7', 'Core i5'] },
  ],
};

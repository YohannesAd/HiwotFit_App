export const finiteNumber = {
  validator: value => value == null || Number.isFinite(value),
  message: 'Value must be a finite number',
};

export const wholeCount = {
  validator: value => value == null || (Number.isSafeInteger(value) && value >= 0),
  message: 'Value must be a non-negative whole number',
};

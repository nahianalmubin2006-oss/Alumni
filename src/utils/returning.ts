/** True while the page on screen was reached with Back, so a long list can reopen where it was left. */
let returning = false;
export const setReturning = (value: boolean) => {
  returning = value;
};
export const isReturning = () => returning;

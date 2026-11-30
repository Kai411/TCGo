/**
 * Stops the page behind a sheet from scrolling while `open` is true. Counts
 * open sheets, so two sheets don't unlock each other.
 */
let locks = 0;

export const useSheetScrollLock = (open: Ref<boolean>) => {
  if (!import.meta.client) return;
  let held = false;
  const set = (want: boolean) => {
    if (want === held) return;
    held = want;
    locks += want ? 1 : -1;
    document.documentElement.style.overflow = locks > 0 ? "hidden" : "";
  };
  watch(open, set, { immediate: true });
  onBeforeUnmount(() => set(false));
};

export const clampScale = (value: number) => Math.min(6, Math.max(1, value));
export function imageOffset(value: number, size: number, frame: number, scale: number) {
  const bound = Math.max(0, (size * scale - frame) / 2);
  return Math.min(bound, Math.max(-bound, value));
}

// Match the card's object-fit: cover crop without distorting the preview.
export function coverTransform(card: Pick<DOMRect, "width" | "height">, preview: Pick<DOMRect, "width" | "height">) {
  const scale = Math.max(card.width / preview.width, card.height / preview.height);
  return {
    scale,
    insetX: Math.max(0, (preview.width - card.width / scale) / 2),
    insetY: Math.max(0, (preview.height - card.height / scale) / 2),
  };
}

// Keep the latch across item remounts so touchpad momentum cannot page repeatedly.
export function trackpadSwipe() {
  let last = -Infinity,
    sum = 0,
    locked = false;
  return (dx: number, dy: number, time: number): -1 | 0 | 1 => {
    if (time - last > 180) {
      locked = false;
      sum = 0;
    }
    last = time;
    if (locked) return 0;
    if (Math.abs(dy) > Math.abs(dx) * 0.65) {
      locked = true;
      return 0;
    }
    if (dx * sum < 0) sum = 0;
    sum += dx;
    if (Math.abs(sum) < 84) return 0;
    locked = true;
    return sum > 0 ? 1 : -1;
  };
}

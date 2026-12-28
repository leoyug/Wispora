// Textareas expose selection offsets but no caret width. Measure the same
// wrapped text without modifying its value, selection or IME composition.
export function attachDetailCaret(input: HTMLTextAreaElement) {
  const host = input.closest<HTMLElement>(".wd-edit");
  if (!host || matchMedia("(forced-colors: active), (pointer: coarse)").matches) return;
  const mirror = document.createElement("div");
  mirror.className = "wd-caret-mirror";
  mirror.ariaHidden = "true";
  const text = document.createTextNode("");
  mirror.append(text);
  const bar = document.createElement("span");
  bar.className = "wd-caret";
  bar.ariaHidden = "true";
  host.append(mirror, bar);
  let composing = false;
  const range = document.createRange();
  function native() {
    bar.hidden = true;
    input.style.removeProperty("caret-color");
  }
  function sync() {
    if (document.activeElement !== input || composing || input.readOnly ||
        input.selectionStart !== input.selectionEnd) return native();
    const value = input.value + "\u200b";
    if (text.data !== value) text.data = value;
    range.setStart(text, input.selectionStart);
    range.collapse(true);
    const rect = range.getBoundingClientRect();
    const box = mirror.getBoundingClientRect();
    const top = rect.top - box.top - input.scrollTop;
    if (!rect.height || top < 0 || top + rect.height > box.height + 1) return native();
    bar.style.left = Math.min(rect.left - box.left, box.width - 2) + "px";
    bar.style.top = top + "px";
    bar.style.height = rect.height + "px";
    input.style.caretColor = "transparent";
    bar.hidden = false;
    for (const animation of bar.getAnimations()) animation.currentTime = 0;
  }
  function composition(event: Event) {
    composing = event.type === "compositionstart";
    sync();
  }
  const events = ["focus", "blur", "input", "scroll", "selectionchange"];
  for (const name of events) input.addEventListener(name, sync);
  input.addEventListener("compositionstart", composition);
  input.addEventListener("compositionend", composition);
  const observer = new ResizeObserver(sync);
  observer.observe(input);
  sync();
  return () => {
    observer.disconnect();
    for (const name of events) input.removeEventListener(name, sync);
    input.removeEventListener("compositionstart", composition);
    input.removeEventListener("compositionend", composition);
    native();
    bar.remove();
    mirror.remove();
  };
}

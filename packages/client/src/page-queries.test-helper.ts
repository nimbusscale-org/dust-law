export function findButtons(name: string): HTMLButtonElement[] {
  return [...document.querySelectorAll("button")].filter(
    (button) => button.textContent.trim() === name,
  );
}

export function findButton(name: string): HTMLButtonElement {
  const [button] = findButtons(name);
  if (button === undefined) {
    throw new Error(`The page has no button named "${name}".`);
  }
  return button;
}

export function findOne(selector: string): Element {
  const [element, ...others] = document.querySelectorAll(selector);
  if (element === undefined || others.length > 0) {
    throw new Error(`Expected exactly one ${selector}.`);
  }
  return element;
}

export function valuesOf(attribute: string): (string | null)[] {
  return [...document.querySelectorAll(`[${attribute}]`)]
    .map((element) => element.getAttribute(attribute))
    .toSorted();
}

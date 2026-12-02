export const SVG_NS = "http://www.w3.org/2000/svg";

// Create an SVG element with attributes set in insertion order.
export function svg(tag, attributes = {}, text = "") {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  if (text) element.textContent = text;
  return element;
}

export function setLine(line, x1, y1, x2, y2) {
  line.setAttribute("x1", String(x1));
  line.setAttribute("y1", String(y1));
  line.setAttribute("x2", String(x2));
  line.setAttribute("y2", String(y2));
}

// Size a rect around its group's origin.
export function setCenteredRect(rect, width, height) {
  rect.setAttribute("x", String(-width / 2));
  rect.setAttribute("y", String(-height / 2));
  rect.setAttribute("width", String(width));
  rect.setAttribute("height", String(height));
}

export function appendText(parent, tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.textContent = text;
  parent.append(element);
  return element;
}

export function appendListItems(list, items) {
  items.forEach((item) => appendText(list, "li", "", item));
  return list;
}

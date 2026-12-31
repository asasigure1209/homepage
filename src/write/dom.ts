// 画面の部品を探す、作る

export const find = <T extends HTMLElement>(id: string) =>
  document.getElementById(id) as T;

export const make = (tag: string, className: string, text: string) => {
  const element = document.createElement(tag);
  element.className = className;
  element.textContent = text;
  return element;
};

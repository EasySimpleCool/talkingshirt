import { renderHtml } from "../lib/render-template.js";

/** @type { import('@storybook/html-vite').Meta } */
export default {
  title: "Figma/IconText",
  tags: ["autodocs"],
  parameters: {
    docs: {
      description: {
        component:
          "Icon + label pair (`308:1314`). Template: `icon-text.html`. Used in Header for About/Close toggle.",
      },
    },
  },
  argTypes: {
    label: { control: "text" },
    icon: { control: "select", options: ["ball", "close", "zoom-in", "zoom-out"] },
  },
};

/**
 * @param {{ label: string, icon: string }} args
 */
function renderIconText({ label, icon }) {
  return renderHtml(`
    <span class="icon-text" data-row data-gap="2xs">
      <span class="icon-text__label type-small">${label}</span>
      <svg class="icon-text__icon" aria-hidden="true"><use href="#icon-${icon}" /></svg>
    </span>
  `);
}

export const About = {
  args: {
    label: "About",
    icon: "ball",
  },
  render: renderIconText,
};

export const Close = {
  args: {
    label: "Close",
    icon: "close",
  },
  render: renderIconText,
};

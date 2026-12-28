import type { Edition } from "./data";

// Only the V2 product example uses the prototype's seven-item layout.
export function paperExample(base: Edition, english: boolean): Edition {
  const [first, second] = base.groups;
  if (!first || !second) return base;
  return {
    ...base,
    title: english ? "The Art of Leaving Space" : "留白的分寸",
    intro: english
      ? "Readymag fills the screen with type and photographs. Framer shows just a sliver of an image. This week, I kept noticing where each designer chose to leave space."
      : "Readymag 把大字和照片拼满首屏，Framer 却只露出半张图。这周翻看收藏时，我开始留意它们把空白留在了哪里。",
    closing: english
      ? "Next time you lay out a page, leave room for the one line you want people to see. Then play with the space that’s left."
      : "下次排版，先给最想让人看见的那句话留个位置。\n剩下的地方，再放开手去玩。",
    groups: [
      { ...first, title: english ? "The first screen" : "首屏的取舍" },
      {
        ...second,
        title: english ? "Design galleries" : "逛逛作品库",
        items: second.items.map((item) =>
          item.name !== "Minimal Gallery"
            ? item
            : {
                ...item,
                level: "brief",
                comment: english
                  ? "Pick another photo-led homepage and compare the space between the headline and the image."
                  : "挑一张同样以摄影为主的首页，比较标题和照片之间留了几行字的距离。",
              },
        ),
      },
      {
        title: english ? "Further reading" : "延伸阅读",
        intro: "",
        items: [
          { name: "Practical Typography — Line length", url: "practicaltypography.com/line-length.html" },
          { name: "Learn Design — Typography", url: "web.dev/learn/design/typography" },
        ].map((item, index) => ({
          ...item,
          id: "reading-" + index,
          level: "source",
          comment: "",
          image: "",
          related: false,
        })),
      },
    ],
  };
}

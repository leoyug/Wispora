// The editor and the generation request resolve the same language-specific defaults.
export const digestPrompts = {
  zh: {
    itemPrompt: "为每条有足够依据的收藏写一段简短的编辑推荐。先说清它解决的具体问题或值得注意的细节，再说明它和本组主题的关系。重点推荐可用两句，普通条目一句即可。\n直接写内容，不复述标题，不用「标题表明」「可以检查」「值得关注」等套话。同组条目各写一个不同的看点，不重复组导语。只依据所给素材，不猜测功能、效果或使用体验。延伸阅读也写一两句。依据不足时，围绕标题或标签提出一个具体的观察问题。",
    headlinePrompt: "读完本期素材，选一个最值得记住的角度写杂志标题。可以聚焦一个亮点、对照两个话题、提出一个问题，或写出有依据的编辑判断。\n像杂志编辑写给读者那样，用自然、有节奏的中文，围绕一个核心观点展开，舍弃次要信息。先在内部构思三个不同角度的标题，默读比较，只输出最有记忆点的一个。不要展示候选或推理过程。\n中文优先 8–18 个字，尽量在两行内读完。用具体的事物和动作，允许有趣的表达，最多提一个有辨识度的产品名。\n变化句式，避免连续几期雷同。不要罗列名称、拼接标签或强行概括所有收藏。避免日期、期号和「本期收藏回顾」「设计与开发的新发现」等泛泛的标题。不虚构数字、趋势或产品能力。",
    leadPrompt: "按推荐顺序选出最多五个不同的本期项目，少于五个时全部列出。把最能代表标题的产品放在第一位。\n提取简短的原名，保留原有拼写，去掉宣传语、网站后缀和冗长的功能描述。例如 Detent UI: React Components for shadcn and AI Apps 只保留 Detent UI。\n列表展示示例：本期推荐：A、B、C、D、E 等 N 个。全部列出时省略总数。",
  },
  en: {
    itemPrompt: "Write a short editorial note for each save with enough evidence. Start with a concrete problem or distinctive detail and connect it to the group theme. Use up to two sentences for a feature and one for a regular item.\nAvoid repeating the title or group summary, filler like ‘the title suggests’ or ‘worth checking out’, and repetitive openings. Give each item a distinct angle. Use only supplied evidence. Never invent features, results or firsthand experience. Include a sentence or two for further reading. With limited evidence, ask a specific question grounded in the title or tags.",
    headlinePrompt: "Read this issue’s sources and write a distinctive magazine headline. Pick one standout, contrast two topics, ask a question or offer a grounded editorial observation.\nUse natural, rhythmic language. Focus on one idea and leave secondary details out. Privately consider three distinct angles and return only the most memorable headline, without alternatives or reasoning.\nAim for 5–10 English words and two lines at most. Prefer concrete objects and actions. Be playful when appropriate. Use at most one recognizable product name.\nVary sentence patterns across issues. Avoid lists of names, concatenated tags, dates, issue numbers and generic roundup titles. Do not force every item into one theme or invent numbers, trends or capabilities.",
    leadPrompt: "Select up to five distinct current picks in editorial order. Include all if fewer than five. Lead with the product that best represents the headline.\nUse short original names. Keep the spelling and remove slogans, site suffixes and long descriptions. For example, shorten Detent UI: React Components for shadcn and AI Apps to Detent UI.\nExample: In this issue: A, B, C, D, E and more (N in total). Omit the total when all items are listed.",
  },
};
export const digestPromptLimit = 3000;

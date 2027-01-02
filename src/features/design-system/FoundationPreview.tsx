import { bindImageZoom } from "@/src/design-system/imageZoom";
import "@/src/design-system/imageZoom.css";
import { useCallback, useState, type CSSProperties } from "react";
import { Button } from "@/src/components/ui/Button";
import { SelectMenu } from "@/src/components/ui/SelectMenu";
import { Tab, TabList, TabPanel, Tabs } from "@/src/components/ui/Tabs";
import { sidebarCssVariables } from "@/src/design-system/sidebar";
import { t } from "@/src/i18n/ui";
import { getPrimitiveReferences, getTokenDisplay, primitiveTokens, semanticTokens } from "./tokenCatalog";

function TokenValues({ tokens, isDark }: { tokens: string[]; isDark: boolean }) {
  const usesSmoothRadii = CSS.supports("corner-shape", "superellipse(1.6)");
  return <div className="preview-table-scroll preview-table-scroll-compact" role="region" aria-label={t("变量与值")} tabIndex={0}>
    <table className="preview-table token-values" aria-label={t("变量与值")}>
      <thead><tr><th scope="col">{t("变量")}</th><th scope="col">{t("值")}</th></tr></thead>
      <tbody>
        {tokens.map((token) => {
          const { value, alias } = getTokenDisplay(token, isDark, usesSmoothRadii);
          const isRadius = token.startsWith("--radius-");
          return <tr key={token}>
            <th scope="row"><span className="token-value-name">
              {isRadius && <span className="token-shape-sample" aria-hidden="true" style={{ borderRadius: `var(${token})` }} />}
              <code>{token}</code>
            </span></th>
            <td>{alias && <div><code>{alias}</code></div>}{value}</td>
          </tr>;
        })}
      </tbody>
    </table>
  </div>;
}


const geometryGroups = [
  { label: "间距", description: "基础间距与卡片、侧栏使用的语义间距。", match: /^--(?:spacing|space)-/ },
  { label: "尺寸与比例", description: "布局宽度、控件尺寸和封面宽高比。", match: /^--(?:size|sizing|aspect|sidebar-width|toast-width)/ },
  { label: "圆角", description: "平滑圆角适配浏览器能力，样例显示当前实际半径。", match: /^--(?:radius|corner-shape)-/ },
] as const;

const motionTokens = /^--(?:duration|ease|check|toggle|acc|pulse|reveal|modal|toast-(?!width))/;

const shadowExamples = [
  {
    label: "表面描边",
    shadow: "--shadow-surface-border",
    light: "1px Neutral 950 外描边，7% 不透明度。",
    dark: "1px Neutral 25 外描边，7% 不透明度。",
    usage: "侧栏与设置分隔线、设置列表和其他平面容器的外框。",
  },
  {
    label: "控件阴影",
    shadow: "--shadow-control-raised",
    light: "0.5px 外描边，叠加 1px 和 2px 模糊的近投影。",
    dark: "0.5px 白色内描边，7% 不透明度。",
    usage: "默认卡片、搜索入口、筛选按钮、设置控件与开关滑块。",
  },
  {
    label: "浮层阴影",
    shadow: "--shadow-floating",
    light: "0.5px 外描边，叠加 3px、12px 和 16px 模糊的投影。",
    dark: "0.5px 白色内描边，叠加 3px、8px 和 12px 模糊的投影。",
    usage: "筛选菜单、提示气泡，以及卡片、搜索入口和部分按钮的悬停态。",
  },
  {
    label: "纸张阴影",
    shadow: "--shadow-paper",
    light: "细外描边与轻投影",
    dark: "细内描边与轻投影",
    usage: "文章阅读纸面",
  },
  {
    label: "窗口阴影",
    shadow: "--shadow-window",
    light: "0.5px 黑色外描边，叠加 40px 和 32px 模糊的投影。",
    dark: "0.5px 白色内描边，叠加 40px 和 32px 模糊的投影。",
    usage: "搜索面板、收藏详情、快速收藏浮层与确认对话框。",
  },
] as const;

const semanticShadowUsage = [
  ...shadowExamples.map(({ shadow, usage }) => [shadow, usage] as const),
  ["--shadow-control-selected", "搜索面板筛选按钮展开时的控件阴影。"],
  ["--shadow-floating-selected", "搜索面板筛选按钮展开并悬停时的浮层阴影。"],
  ["--shadow-floating-drop", "浮层阴影和通知的投影。"],
  ["--border-width-floating", "浮层和通知的描边宽度。"],
] as const;

const primitiveShadowUsage = [
  ["--border-width-half", "浅色主题 · 控件阴影、浮层阴影的外描边宽度。"],
  ["--border-width-one", "深浅主题 · 表面描边的宽度。深色主题也用于通知轮廓。"],
  ["--shadow-base-control-drop", "浅色主题 · 控件阴影的两层投影。"],
  ["--shadow-base-floating-drop-light", "浅色主题 · 浮层阴影和通知共用的三层投影。"],
  ["--shadow-base-floating-drop-dark", "深色主题 · 浮层阴影和通知共用的三层投影。"],
  ["--shadow-base-window-outline", "浅色主题 · 窗口阴影的外描边。"],
  ["--shadow-base-paper-drop", "文章阅读纸面"],
  ["--shadow-base-window-drop", "深浅主题 · 窗口阴影共用的两层投影。"],
  ["--shadow-base-inset", "深色主题 · 控件阴影、浮层阴影和窗口阴影共用的内描边。"],
] as const;

function ShadowTokenTable({ isDark, semantic }: { isDark: boolean; semantic: boolean }) {
  const rows = semantic ? semanticShadowUsage : primitiveShadowUsage;
  const label = t(semantic ? "阴影语义变量" : "阴影基础变量");
  return <div className="preview-table-scroll" role="region" aria-label={label} tabIndex={0}>
    <table className="preview-table shadow-token-table" aria-label={label}>
      <thead>
        <tr>
          <th scope="col">{t("变量")}</th>
          <th scope="col">{t("声明")}</th>
          {semantic && <th scope="col">{t("引用的基础变量")}</th>}
          <th scope="col">{t("用途")}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([token, usage]) => (
          <tr key={token}>
            <th scope="row"><code>{token}</code></th>
            <td><code>{getTokenDisplay(token, isDark, false).declaration}</code></td>
            {semantic && <td>
              <ul className="shadow-token-references">
                {getPrimitiveReferences(token, isDark).map((name) => <li key={name}><code>{name}</code></li>)}
              </ul>
            </td>}
            <td>{t(usage)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>;
}

function TokenLists({ match, label, isDark }: { match: RegExp; label: string; isDark: boolean }) {
  const primitives = Object.keys(primitiveTokens).filter((token) => match.test(token));
  const semantics = Object.keys(semanticTokens).filter((token) => match.test(token));

  if (!primitives.length || !semantics.length) {
    return <TokenValues tokens={[...primitives, ...semantics]} isDark={isDark} />;
  }

  return <Tabs defaultSelectedKey="semantic">
    <TabList aria-label={label}>
      <Tab id="semantic">{t("语义变量")}</Tab>
      <Tab id="primitive">{t("基础变量")}</Tab>
    </TabList>
    <TabPanel id="semantic"><TokenValues tokens={semantics} isDark={isDark} /></TabPanel>
    <TabPanel id="primitive"><TokenValues tokens={primitives} isDark={isDark} /></TabPanel>
  </Tabs>;
}

export function FoundationPreview({ isDark }: { isDark: boolean }) {
  return <div className="foundation-preview" style={sidebarCssVariables as CSSProperties}>
    {geometryGroups.map(({ label, description, match }) => (
      <section className="palette-family" key={label}>
        <div>
          <h3>{t(label)}</h3>
          <p className="token-catalog-note">{t(description)}</p>
        </div>
        <TokenLists match={match} label={t(label)} isDark={isDark} />
      </section>
    ))}
  </div>;
}

export function EffectsPreview({ isDark }: { isDark: boolean }) {
  const open = t("放大图片"), close = t("收起图片"), label = t("图片预览");
  const attachZoom = useCallback((node: HTMLImageElement | null) => {
    if (node) return bindImageZoom(node, { open, close, label });
  }, [open, close, label]);
  const [duration, setDuration] = useState("--duration-fast");
  const [active, setActive] = useState(false);

  return <div className="foundation-preview">
    <section className="palette-family">
      <div>
        <h3>{t("阴影")}</h3>
        <p className="token-catalog-note">{t("切换主题可查看描边和投影的变化。")}</p>
      </div>
      <ul className="shadow-examples">
        {shadowExamples.map((example) => (
          <li key={example.label}>
            <div
              className="shadow-example-surface"
              aria-hidden="true"
              style={{ boxShadow: `var(${example.shadow})` }}
            />
            <div>
              <h4>{t(example.label)}</h4>
              <p>{t(isDark ? example.dark : example.light)}</p>
            </div>
          </li>
        ))}
      </ul>
      <div className="shadow-token-guide">
        <h4>{t("阴影变量")}</h4>
        <p className="token-catalog-note">{t("上方示例展示完整的阴影样式。基础变量表标出每个描边或投影用在哪种主题和样式中。")}</p>
      </div>
      <Tabs defaultSelectedKey="semantic">
        <TabList aria-label={t("阴影变量")}>
          <Tab id="semantic">{t("语义变量")}</Tab>
          <Tab id="primitive">{t("基础变量")}</Tab>
        </TabList>
        <TabPanel id="semantic"><ShadowTokenTable isDark={isDark} semantic /></TabPanel>
        <TabPanel id="primitive"><ShadowTokenTable isDark={isDark} semantic={false} /></TabPanel>
      </Tabs>
    </section>
    <section className="palette-family">
      <div>
        <h3>{t("动效")}</h3>
        <p className="token-catalog-note">{t("通过时长与缓动区分悬停、展开和反馈。")}</p>
      </div>
      <div className="component-row">
        <SelectMenu label={t("动效时长")} value={duration} options={Object.entries(primitiveTokens)
          .filter(([token]) => token.startsWith("--duration-"))
          .map(([value, label]) => ({ value, label: `${value} · ${label}` }))} onChange={setDuration} />
        <Button onPress={() => setActive((value) => !value)}>{t("播放动效")}</Button>
      </div>
      <div className="token-motion-track" aria-hidden="true">
        <span className={active ? "is-active" : undefined} style={{ transitionDuration: `var(${duration})` }} />
      </div>
      <TokenLists match={motionTokens} label={t("动效")} isDark={isDark} />
    </section>
    <section className="palette-family">
      <div>
        <h3>{t("图片原位缩放")}</h3>
        <p className="token-catalog-note">{t("按住图片轻微缩小，松开放大。再次点击或按 Esc 回到原位。")}</p>
      </div>
      <img className="image-zoom-demo" src="/assets/covers/gradient-wall/01.webp" alt={t("渐变封面")}
        ref={attachZoom} />
      <p className="token-catalog-note">{t("按压 97.5% · 90ms　回弹 150ms　放大 440ms　收回 320ms")}</p>
    </section>
  </div>;
}

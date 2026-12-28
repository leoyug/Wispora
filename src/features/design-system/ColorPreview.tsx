import { ChevronRightIcon } from "@/src/components/ui/icons";
import { useId } from "react";
import { Button } from "@/src/components/ui/Button";
import { Tab, TabList, TabPanel, Tabs } from "@/src/components/ui/Tabs";
import { t } from "@/src/i18n/ui";
import { semanticColorUsage } from "./semanticColorUsage";
import { colorTokens, primitiveColorTokens } from "./tokenCatalog";

const paletteFamilies = [
  { name: "collection", label: "灵感集图标", description: "侧栏灵感集的分层图标" },
  { name: "neutral", label: "中性色", description: "用于画布、表面、边框和文字的明度层次。" },
  { name: "brand", label: "品牌色", description: "深浅主题的品牌强调色与 Logo 一致，均使用 Brand 500。" },
  { name: "red", label: "红色", description: "用于错误反馈与危险操作。" },
  { name: "orange", label: "橙色", description: "用于警告、选中与需要可读对比度的强调。" },
  { name: "yellow", label: "黄色", description: "用于等待和处理中状态。" },
  { name: "green", label: "绿色", description: "用于成功与完成反馈。" },
  { name: "blue", label: "蓝色", description: "用于信息和说明性反馈。" },
] as const;

const colorRoles = [
  { name: "content", label: "内容色", description: "用于标题、正文、辅助文字和特定背景上的文字。" },
  { name: "background", label: "背景色", description: "用于画布、内容表面、选中背景与遮罩。" },
  { name: "border", label: "边框色", description: "用于分隔线、容器边界和键盘焦点。" },
  { name: "action", label: "操作色", description: "用于主要操作及其悬停、强调和选中状态。" },
  { name: "feedback", label: "反馈色", description: "用于成功、警告、错误、信息和等待状态的内容与底色。" },
] as const;

type ColorSample = { token: string; value: string; alias?: string; opacity?: string };

function ColorRows({ samples }: { samples: ColorSample[] }) {
  return <div className="preview-table-scroll" role="region" aria-label={t("语义变量")} tabIndex={0}>
    <table className="preview-table token-color-list" aria-label={t("语义变量")}>
      <thead>
        <tr><th scope="col">{t("变量")}</th><th scope="col">{t("色值与来源")}</th><th scope="col">{t("用途")}</th></tr>
      </thead>
      <tbody>
        {samples.map(({ token, value, alias, opacity }) => (
          <tr key={token}>
            <th scope="row">
              <span className="token-color-name">
                <span className={opacity ? "token-swatch token-swatch-alpha" : "token-swatch"} aria-hidden="true">
                  <span style={{ backgroundColor: `var(${token})` }} />
                </span>
                <code>{token}</code>
              </span>
            </th>
            <td>
              <code>{value}</code>
              {alias && <div className="token-color-source"><code>{alias}</code></div>}
            </td>
            <td>{t(semanticColorUsage[token]!)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>;
}

export type ColorPreviewTab = "primitive" | "semantic";

export function ColorPreview({ isDark, selectedTab, onTabChange, collapsedGroups, onToggleGroup }: {
  isDark: boolean;
  selectedTab: ColorPreviewTab;
  onTabChange: (tab: ColorPreviewTab) => void;
  collapsedGroups: readonly string[];
  onToggleGroup: (group: string) => void;
}) {
  const groupId = useId();
  return <Tabs selectedKey={selectedTab} onSelectionChange={(tab) => {
    if (tab === "primitive" || tab === "semantic") onTabChange(tab);
  }} className="color-preview">
    <TabList aria-label={t("变量层级")}>
      <Tab id="semantic">{t("语义变量")}</Tab>
      <Tab id="primitive">{t("基础变量")}</Tab>
    </TabList>
    <TabPanel id="primitive" shouldForceMount className="color-preview-block">
      <p className="token-catalog-note">{t("七组色阶和五种灵感集图标专色由浅色与深色主题共用。")}</p>
      <div className="color-preview-groups">
        {paletteFamilies.map(({ name, label, description }) => {
          const samples = primitiveColorTokens.filter(({ token }) => token.startsWith(`--color-${name}-`));
          return <section className="palette-family" key={name}>
            <div>
              <h4>{t(label)}</h4>
              <p className="token-catalog-note">{t(description)}</p>
            </div>
            <dl className="palette-scale">
              {samples.map(({ token, value }) => (
                <div key={token} title={token}>
                  <dt><span className="sr-only">{token}</span><span aria-hidden="true">{token.split("-").at(-1)}</span></dt>
                  <dd><span className="palette-swatch" style={{ backgroundColor: `var(${token})` }} aria-hidden="true" /><code>{value}</code></dd>
                </div>
              ))}
            </dl>
          </section>;
        })}
      </div>
    </TabPanel>

    <TabPanel id="semantic" shouldForceMount className="color-preview-block">
      <p className="token-catalog-note">{t("切换主题可查看色阶来源。半透明色标注不透明度，色块对照浅色和深色底。")}</p>
      <div className="color-preview-groups">
        {colorRoles.map(({ name, label, description }) => {
          const expanded = !collapsedGroups.includes(name);
          const panelId = `${groupId}-${name}`;
          const samples = colorTokens.filter(({ token }) => token.startsWith(`--color-${name}-`)).map(({ token, value, darkValue, alias, darkAlias, opacity, darkOpacity }) => ({
            token, value: isDark ? darkValue : value, alias: isDark ? darkAlias : alias, opacity: isDark ? darkOpacity : opacity,
          }));
          return <section key={name} className="palette-family">
            <h4>
              <Button variant="ghost" className="color-role-trigger" aria-expanded={expanded} aria-controls={panelId} onPress={() => onToggleGroup(name)}>
                <ChevronRightIcon className="color-role-chevron" size={18} aria-hidden="true" />
                {t(label)}
              </Button>
            </h4>
            <div id={panelId} className="color-role-content" hidden={!expanded}>
              <p className="token-catalog-note">{t(description)}</p>
              <ColorRows samples={samples} />
            </div>
          </section>;
        })}
      </div>
    </TabPanel>
  </Tabs>;
}

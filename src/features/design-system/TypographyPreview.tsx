import { t } from "@/src/i18n/ui";
import { getTokenDisplay, primitiveTokens } from "./tokenCatalog";

const typeScale = [
  { role: "Heading / Page", token: "--text-heading", lineHeight: 32, weight: 500, usage: "工作台、设置和往期简报的页面主标题。" },
  { role: "Heading / Section", token: "--text-section-heading", lineHeight: 27, weight: 500, usage: "设计系统预览的章节标题。" },
  { role: "Heading / Dialog", token: "--text-section-heading", lineHeight: 27, weight: 500, usage: "表单、确认和简短提示弹窗的标题。" },
  { role: "Heading / Item", token: "--text-title", lineHeight: 22, weight: 500, usage: "收藏卡片标题与较短的内容标题。" },
  { role: "Body / Prose", token: "--text-prose", lineHeight: 24, weight: 400, usage: "需要连续阅读的内容。" },
  { role: "Body / Description", token: "--text-control", lineHeight: 20, weight: 400, usage: "收藏卡片与详情描述。" },
  { role: "Body / Default", token: "--text-body", lineHeight: 20, weight: 400, usage: "侧栏导航和常用操作文字。" },
  { role: "Label / Group", token: "--text-body", lineHeight: 20, weight: 500, usage: "设置页内容区的分组标题。" },
  { role: "Label / Control", token: "--text-control", lineHeight: 20, weight: 400, usage: "紧凑控件的文字及辅助说明。" },
  { role: "Label / Navigation", token: "--text-label", lineHeight: 18, weight: 400, usage: "工作台和设置页的侧栏分组标题。" },
  { role: "Caption / Metadata", token: "--text-caption", lineHeight: 16, weight: 400, usage: "设计系统色值、资产规格等补充信息。" },
] as const;

export function TypographyPreview() {
  return <div className="typography-preview">
    <div>
      <h3>{t("字体阶梯")}</h3>
      <p className="token-catalog-note">{t("每行展示文字样式的示例、字号、行高、字重和用途。")}</p>
    </div>
    <div className="preview-table-scroll" role="region" aria-label={t("字体阶梯")} tabIndex={0}>
      <table className="preview-table typography-scale" aria-label={t("字体阶梯")}>
        <thead>
          <tr><th scope="col">{t("文字样式")}</th><th scope="col">{t("示例")}</th><th scope="col">{t("字号、行高与字重")}</th><th scope="col">{t("用途")}</th></tr>
        </thead>
        <tbody>
          {typeScale.map(({ role, token, lineHeight, weight, usage }) => (
            <tr key={role}>
              <th scope="row">{role}</th>
              <td><span className="typography-specimen" style={{ fontSize: `var(${token})`, lineHeight: `${lineHeight}px`, fontWeight: weight }}>{t("收藏灵感，随时找回")}</span></td>
              <td className="typography-measure">{getTokenDisplay(token, false, false).value} / {lineHeight}px · {weight}</td>
              <td>{t(usage)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    <div>
      <h3>{t("系统字体")}</h3>
      <p className="token-catalog-note">{t("界面由系统字体渲染中文、英文与数字。品牌字标使用独立的轮廓图形。")}</p>
      <code className="typography-family">{primitiveTokens["--font-system"]}</code>
      <p className="token-catalog-note">{t("字重 400 / 500，按内容层级和控件用途选用。")}</p>
    </div>
  </div>;
}

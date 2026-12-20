import { isZenMux, mediaCatalog } from "@/src/ai/mediaCapabilities";
import { useEffect, useRef, useState } from "react";
import { requestAiModels } from "@/src/ai/client";
import { aiModelLabel, aiProviderPresets } from "@/src/ai/presets";
import type { AiModelOption, AiProviderId, AiSettings } from "@/src/ai/types";
import { SettingsRow } from "@/src/components/settings/SettingsPrimitives";
import { Button } from "@/src/components/ui/Button";
import { Field } from "@/src/components/ui/Field";
import { SelectMenu } from "@/src/components/ui/SelectMenu";
import { t, tf } from "@/src/i18n/ui";

const manualSelection = "manual";
const modelSelection = (id: string) => `model:${id}`;

interface AiModelSelectProps {
  provider: AiProviderId;
  value: string;
  onChange: (model: string) => void;
  settings?: AiSettings;
  apiKey?: string;
  onCatalog?: (media: AiSettings["media"]) => void;
}

export function AiModelSelect({ provider, value, onChange, settings, apiKey, onCatalog }: AiModelSelectProps) {
  const [manual, setManual] = useState(false);
  const [catalog, setCatalog] = useState<AiModelOption[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const requestId = useRef(0);
  const endpoint = settings?.endpoint;
  useEffect(() => {
    requestId.current += 1;
    setCatalog(null); setLoading(false); setError("");
    return () => { requestId.current += 1; };
  }, [provider, endpoint, apiKey]);

  const preset = settings && isZenMux(settings) ? "zenmux" : provider;
  const models: readonly AiModelOption[] = catalog ?? (preset === "custom" ? [] : aiProviderPresets[preset].models.map((id) => ({ id })));
  // Keep a saved/typed model visible even when it is absent from a refreshed catalog.
  const options = (catalog || preset === "zenmux") && value && !models.some((model) => model.id === value) ? [{ id: value }, ...models] : models;
  const isCustom = manual || !options.some((model) => model.id === value);
  const selectModel = (selection: string) => {
    setManual(selection === manualSelection);
    const model = options.find(({ id }) => modelSelection(id) === selection);
    if (model) onChange(model.id);
  };
  const refresh = async () => {
    if (!settings) return;
    const id = ++requestId.current;
    setLoading(true); setError("");
    try {
      const result = await requestAiModels({ ...settings, apiKey: apiKey?.trim() || undefined });
      if (requestId.current === id) { setCatalog(result); onCatalog?.(mediaCatalog(settings.endpoint, result)); }
    } catch (reason) {
      if (requestId.current === id) setError(reason instanceof Error ? t(reason.message) : t("获取模型失败，请重试或手动填写模型 ID。"));
    } finally {
      if (requestId.current === id) setLoading(false);
    }
  };

  const description = catalog ? t("选择用于整理收藏和生成简报的模型。") : preset === "ollama" ? t("获取本地已安装的模型，或填写模型名称。") : preset === "custom"
    ? t("填写提供商的模型 ID")
    : t("列表显示预设模型。输入密钥后可获取服务商的模型列表。");

  return <SettingsRow title={t("模型")} description={description} align="first-control" control={<div className="ai-model-control" aria-busy={loading}>
    <Button variant="ghost" className="model-refresh" size="sm" isDisabled={!settings || loading} onPress={() => void refresh()}>{loading ? t("正在获取…") : t("获取模型")}</Button>
    {options.length > 0 ? <SelectMenu searchPlaceholder={t("搜索模型")} label={t("模型选择")} value={isCustom ? manualSelection : modelSelection(value)} options={[...options.map((model) => ({ value: modelSelection(model.id), label: model.name && model.name !== model.id ? `${model.name}（${model.id}）` : model.name ?? aiModelLabel(provider, model.id) })), { value: manualSelection, label: t("自定义模型") }]} onChange={selectModel} /> : null}
    {isCustom ? <Field label={t("模型 ID")} value={value} onChange={onChange} placeholder={t("填写提供商的模型 ID")} /> : null}
    <div role="status">{catalog ? <small className="ai-model-hint">{tf("已获取 {count} 个模型。测试连接可确认所选模型是否可用。", { count: catalog.length })}</small> : null}</div>
    {error ? <small className="ai-model-error" role="alert">{error}</small> : null}
  </div>} />;
}

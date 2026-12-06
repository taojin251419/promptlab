import type { VariableDef } from './types';

const VARIABLE_REGEX = /\{\{\s*([a-zA-Z0-9_\u4e00-\u9fa5-]+)\s*\}\}/g;

const KNOWN_LABELS: Record<string, { label: string; description: string }> = {
  topic: { label: '主题', description: '核心讨论或创作的主题' },
  audience: { label: '目标受众', description: '内容的阅读者或使用人群' },
  tone: { label: '语气风格', description: '例如：专业克制、通俗友好、学术严谨' },
  length: { label: '篇幅长度', description: '例如：800字以内、3个段落' },
  reference_text: { label: '参考资料', description: '用于分析或改写的原始文本内容' },
  language: { label: '语言', description: '期望输出的自然语言或编程语言' },
  platform: { label: '发布平台', description: '例如：公众号、小红书、知乎、GitHub' },
  goal: { label: '核心目标', description: '希望达成的具体业务或学习目的' },
  constraints: { label: '限制条件', description: '必须遵守或避免的事项' },
  code: { label: '代码片段', description: '需要审查、重构或解释的源代码' },
};

/**
 * Extract unique variable names in order of first appearance from a prompt template.
 */
export function extractVariableNames(template: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  let match: RegExpExecArray | null;
  const regex = new RegExp(VARIABLE_REGEX.source, 'g');
  while ((match = regex.exec(template)) !== null) {
    const name = match[1];
    if (!seen.has(name)) {
      seen.add(name);
      result.push(name);
    }
  }
  return result;
}

/**
 * Merge extracted variables with existing VariableDef metadata.
 */
export function syncVariableDefs(template: string, existing: VariableDef[] = []): VariableDef[] {
  const names = extractVariableNames(template);
  const existingMap = new Map(existing.map((v) => [v.name, v]));

  return names.map((name) => {
    const found = existingMap.get(name);
    if (found) return found;
    const known = KNOWN_LABELS[name.toLowerCase()];
    return {
      name,
      label: known?.label ?? name,
      description: known?.description ?? `请填写 ${name} 的具体内容`,
      defaultValue: '',
      required: true,
    };
  });
}

export interface SubstitutionResult {
  rendered: string;
  missingRequired: string[];
  usedDefaults: string[];
}

/**
 * Perform purely local variable substitution without any AI API call.
 */
export function substituteVariables(
  template: string,
  defs: VariableDef[],
  values: Record<string, string>
): SubstitutionResult {
  const defMap = new Map(defs.map((d) => [d.name, d]));
  const missingRequired: string[] = [];
  const usedDefaults: string[] = [];

  for (const def of defs) {
    const rawVal = (values[def.name] ?? '').trim();
    const defaultVal = (def.defaultValue ?? '').trim();
    if (!rawVal) {
      if (defaultVal) {
        usedDefaults.push(def.name);
      } else if (def.required) {
        missingRequired.push(def.name);
      }
    }
  }

  const rendered = template.replace(VARIABLE_REGEX, (fullMatch, name: string) => {
    const rawVal = values[name];
    if (rawVal !== undefined && rawVal.trim().length > 0) {
      return rawVal;
    }
    const def = defMap.get(name);
    if (def && def.defaultValue.trim().length > 0) {
      return def.defaultValue;
    }
    return fullMatch;
  });

  return {
    rendered,
    missingRequired,
    usedDefaults,
  };
}

export function exportTemplateAsJson(params: {
  name: string;
  description: string;
  content: string;
  variables: VariableDef[];
}): string {
  return JSON.stringify(
    {
      schemaVersion: 'promptlab-template-v1',
      exportedAt: new Date().toISOString(),
      ...params,
    },
    null,
    2
  );
}

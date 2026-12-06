import test from 'node:test';
import assert from 'node:assert/strict';
import { computeLineDiff } from '../lib/diff';
import { buildUsageMetrics, estimateCost, formatUsageLabel } from '../lib/pricing';
import {
  _resetBetaAuthStateForTests,
  claimFirstRunPasscode,
  verifyBetaPasscode,
  verifySessionToken,
} from '../lib/server/auth';
import { getServerConfig, normalizeDeepSeekBaseUrl } from '../lib/server/config';
import {
  callDeepSeekCompletion,
  DeepSeekApiError,
  streamDeepSeekCompletion,
} from '../lib/server/deepseek';
import {
  buildABEvalMessages,
  buildClarifyMessages,
  buildDiagnosisMessages,
  buildExpertCritiqueMessages,
  buildOptimizeMessages,
  buildReverseMessages,
  safeParseJsonObject,
  splitOptimizeOutput,
} from '../lib/server/prompt-engine';
import {
  _resetQuotaStoreForTests,
  acquireQuotaSlot,
  createRequestFingerprint,
} from '../lib/server/quota';
import {
  appendAssetVersion,
  createNewAsset,
  MemoryPromptStorage,
  parseImportedAssetsJson,
  restoreAssetVersion,
  serializeAssetsToJson,
} from '../lib/storage';
import { CURATED_TEMPLATES, TEMPLATE_CATEGORIES } from '../lib/templates';
import {
  createABTestSchema,
  createOptimizeSchema,
  createReverseSchema,
} from '../lib/validation';
import {
  extractVariableNames,
  substituteVariables,
  syncVariableDefs,
} from '../lib/variables';

function makeSseResponse(chunks: string[]): Response {
  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const c of chunks) {
        controller.enqueue(encoder.encode(c));
      }
      controller.close();
    },
  });
  return new Response(stream, {
    status: 200,
    headers: { 'Content-Type': 'text/event-stream' },
  });
}

// 1. 正常提示词优化（流式 SSE + stream_options.include_usage + 分段解析）
test('1. normal streaming optimization parses content, meta, and real usage', async () => {
  const config = getServerConfig({
    DEEPSEEK_API_KEY: 'test-key-not-real',
    DEEPSEEK_MODEL: 'deepseek-flash',
  });

  let capturedBody: Record<string, unknown> | null = null;
  const mockFetch: typeof fetch = async (_url, init) => {
    capturedBody = JSON.parse(String(init?.body));
    return makeSseResponse([
      'data: {"model":"deepseek-flash","choices":[{"delta":{"content":"请输出清晰代码规范\\n---PROMPTLAB_META---\\n- 采用结构：Markdown"}}]}\n\n',
      'data: {"model":"deepseek-flash","choices":[{"delta":{},"finish_reason":"stop"}],"usage":{"prompt_tokens":120,"completion_tokens":80,"total_tokens":200}}\n\n',
      'data: [DONE]\n\n',
    ]);
  };

  const deltas: string[] = [];
  const messages = buildOptimizeMessages({
    prompt: '帮我写一个 TypeScript 请求封装',
    targetModel: 'codex',
    scenario: 'software-dev',
    mode: 'deep',
    outputLanguage: 'zh-CN',
  });

  const result = await streamDeepSeekCompletion(
    config,
    { messages, fetchImpl: mockFetch },
    { onDelta: (d) => deltas.push(d) }
  );

  assert.equal((capturedBody as Record<string, unknown> | null)?.stream, true);
  assert.deepEqual(
    (capturedBody as Record<string, unknown> | null)?.stream_options,
    { include_usage: true }
  );
  assert.equal(deltas.length > 0, true);
  const split = splitOptimizeOutput(result.content);
  assert.equal(split.optimizedPrompt, '请输出清晰代码规范');
  assert.match(split.changeSummary, /采用结构/);
  assert.equal(result.usage.status, 'measured');
  assert.equal(result.usage.totalTokens, 200);
  assert.equal(typeof result.usage.estimatedCostCNY, 'number');
});

// 2 & 3. 空输入 & 超长输入
test('2 & 3. validation rejects empty input and overlong input', () => {
  const schema = createOptimizeSchema(100);
  const emptyRes = schema.safeParse({ prompt: '   ' });
  assert.equal(emptyRes.success, false);

  const overlongRes = schema.safeParse({ prompt: 'a'.repeat(101) });
  assert.equal(overlongRes.success, false);

  const validRes = schema.safeParse({ prompt: '写一个单元测试提示词' });
  assert.equal(validRes.success, true);
});

// 4. 中文及英文输入
test('4. supports both Simplified Chinese and English prompts', () => {
  const zhMsgs = buildOptimizeMessages({
    prompt: '帮我梳理论文文献综述框架',
    targetModel: 'claude',
    scenario: 'academic-research',
    mode: 'fast',
    outputLanguage: 'zh-CN',
  });
  const enMsgs = buildOptimizeMessages({
    prompt: 'Create a structured SQL performance audit prompt for PostgreSQL',
    targetModel: 'chatgpt',
    scenario: 'software-dev',
    mode: 'deep',
    outputLanguage: 'en-US',
  });

  assert.match(zhMsgs[0].content, /简体中文/);
  assert.match(zhMsgs[1].content, /论文文献综述/);
  assert.match(enMsgs[0].content, /英文/);
  assert.match(enMsgs[1].content, /PostgreSQL/);
});

// 5. 需求不完整与智能澄清解析
test('5. clarification engine builds intent prompt and parses max 3 questions', () => {
  const msgs = buildClarifyMessages({
    prompt: '写个文案',
    targetModel: 'deepseek',
    scenario: 'social-media',
  });
  assert.match(msgs[0].content, /最多 3 个/);
  const parsed = safeParseJsonObject<{
    needsClarification: boolean;
    questions: Array<{ id: string; question: string; defaultAssumption: string }>;
  }>(
    '```json\n{"needsClarification":true,"questions":[{"id":"q1","question":"目标受众是谁？","defaultAssumption":"普通高校学生"}]}\n```'
  );
  assert.equal(parsed?.needsClarification, true);
  assert.equal(parsed?.questions.length, 1);
  assert.equal(parsed?.questions[0].defaultAssumption, '普通高校学生');
});

// 6 & 20. API Key 缺失时不生成虚假结果
test('6 & 20. missing DEEPSEEK_API_KEY fails with 503 and never generates fake output', async () => {
  const config = getServerConfig({ DEEPSEEK_API_KEY: '' });
  await assert.rejects(
    () =>
      callDeepSeekCompletion(config, {
        messages: [{ role: 'user', content: 'hello' }],
      }),
    (err: unknown) => {
      assert.ok(err instanceof DeepSeekApiError);
      assert.equal(err.code, 'API_KEY_MISSING');
      assert.equal(err.httpStatus, 503);
      return true;
    }
  );
});

// 7. API Key 无效
test('7. invalid API key (HTTP 401) maps to API_KEY_INVALID without leaking key', async () => {
  const config = getServerConfig({ DEEPSEEK_API_KEY: 'sk-invalid-secret-xyz' });
  const mockFetch: typeof fetch = async () => new Response('Unauthorized', { status: 401 });

  await assert.rejects(
    () =>
      callDeepSeekCompletion(config, {
        messages: [{ role: 'user', content: 'test' }],
        fetchImpl: mockFetch,
        maxRetries: 0,
      }),
    (err: unknown) => {
      assert.ok(err instanceof DeepSeekApiError);
      assert.equal(err.code, 'API_KEY_INVALID');
      assert.equal(err.message.includes('sk-invalid-secret-xyz'), false);
      return true;
    }
  );
});

// 8. API 限流
test('8. upstream HTTP 429 maps cleanly to RATE_LIMITED', async () => {
  const config = getServerConfig({ DEEPSEEK_API_KEY: 'sk-valid-test' });
  const mockFetch: typeof fetch = async () => new Response('Too Many Requests', { status: 429 });

  await assert.rejects(
    () =>
      callDeepSeekCompletion(config, {
        messages: [{ role: 'user', content: 'test' }],
        fetchImpl: mockFetch,
        maxRetries: 0,
      }),
    (err: unknown) => {
      assert.ok(err instanceof DeepSeekApiError);
      assert.equal(err.code, 'RATE_LIMITED');
      assert.equal(err.httpStatus, 429);
      return true;
    }
  );
});

// 9. 网络中断
test('9. network failure maps to NETWORK_ERROR', async () => {
  const config = getServerConfig({ DEEPSEEK_API_KEY: 'sk-valid-test' });
  const mockFetch: typeof fetch = async () => {
    throw new TypeError('fetch failed');
  };

  await assert.rejects(
    () =>
      callDeepSeekCompletion(config, {
        messages: [{ role: 'user', content: 'test' }],
        fetchImpl: mockFetch,
        maxRetries: 0,
      }),
    (err: unknown) => {
      assert.ok(err instanceof DeepSeekApiError);
      assert.equal(err.code, 'NETWORK_ERROR');
      return true;
    }
  );
});

// 10. 流式输出中断时不伪造用量为 0
test('10. interrupted SSE stream marks usage as unknown_interrupted and never fakes zero', async () => {
  const config = getServerConfig({ DEEPSEEK_API_KEY: 'sk-valid-test' });
  const mockFetch: typeof fetch = async () =>
    makeSseResponse([
      'data: {"model":"deepseek-flash","choices":[{"delta":{"content":"部分输出"}}]}\n\n',
      // Stream closes prematurely without finish_reason or usage chunk
    ]);

  const res = await streamDeepSeekCompletion(
    config,
    {
      messages: [{ role: 'user', content: 'test' }],
      fetchImpl: mockFetch,
    },
    { onDelta: () => {} }
  );

  assert.equal(res.usage.status, 'unknown_interrupted');
  assert.equal(res.usage.totalTokens, null);
  assert.equal(res.usage.estimatedCostCNY, null);
  assert.match(formatUsageLabel(res.usage), /待核算/);
});

// 11. 用户取消生成
test('11. user abort signal cancels request cleanly with ABORTED code', async () => {
  const config = getServerConfig({ DEEPSEEK_API_KEY: 'sk-valid-test' });
  const controller = new AbortController();
  controller.abort();

  await assert.rejects(
    () =>
      callDeepSeekCompletion(config, {
        messages: [{ role: 'user', content: 'test' }],
        signal: controller.signal,
      }),
    (err: unknown) => {
      assert.ok(err instanceof DeepSeekApiError);
      assert.equal(err.code, 'ABORTED');
      return true;
    }
  );
});

// 12. 恶意 HTML / URL 防护与 Base URL SSRF 约束
test('12. server Base URL enforces official DeepSeek HTTPS domain and rejects private hosts', () => {
  assert.equal(
    normalizeDeepSeekBaseUrl('https://api.deepseek.com/'),
    'https://api.deepseek.com'
  );
  assert.equal(
    normalizeDeepSeekBaseUrl('http://127.0.0.1:8080'),
    'https://api.deepseek.com'
  );
  assert.equal(
    normalizeDeepSeekBaseUrl('https://evil.example.com'),
    'https://api.deepseek.com'
  );
});

// 13. 超出每日调用额度、重复提交防护与并发限制
test('13. quota guard enforces daily request limit, daily token limit, duplicate, and concurrency limits', () => {
  _resetQuotaStoreForTests();
  const config = getServerConfig({
    DAILY_REQUEST_LIMIT: '2',
    DAILY_TOKEN_LIMIT: '100',
    SITE_DAILY_TOKEN_LIMIT: '500',
    MAX_CONCURRENT_REQUESTS: '1',
  });

  const fp1 = createRequestFingerprint('client-a', '/api/optimize', 'req-1');
  const slot1 = acquireQuotaSlot({ clientId: 'client-a', fingerprint: fp1, config });
  assert.equal(slot1.allowed, true);

  // Duplicate request blocked while in-flight
  const dup = acquireQuotaSlot({ clientId: 'client-a', fingerprint: fp1, config });
  assert.equal(dup.allowed, false);
  assert.equal(dup.code, 'DUPLICATE_REQUEST');

  // Concurrency limit blocked for different request while slot1 active
  const fp2 = createRequestFingerprint('client-a', '/api/optimize', 'req-2');
  const conc = acquireQuotaSlot({ clientId: 'client-a', fingerprint: fp2, config });
  assert.equal(conc.allowed, false);
  assert.equal(conc.code, 'CONCURRENCY_LIMIT');

  // Release slot1 with 120 tokens -> exceeds daily token limit (100)
  slot1.release(120);
  const fp3 = createRequestFingerprint('client-a', '/api/optimize', 'req-3');
  const tokenBlocked = acquireQuotaSlot({ clientId: 'client-a', fingerprint: fp3, config });
  assert.equal(tokenBlocked.allowed, false);
  assert.equal(tokenBlocked.code, 'DAILY_TOKEN_LIMIT');

  // Separate client hits daily request limit (2)
  const fpB1 = createRequestFingerprint('client-b', '/api/optimize', 'b1');
  const sB1 = acquireQuotaSlot({ clientId: 'client-b', fingerprint: fpB1, config, estimatedCalls: 2 });
  assert.equal(sB1.allowed, true);
  sB1.release(10);

  const fpB2 = createRequestFingerprint('client-b', '/api/optimize', 'b2');
  const reqBlocked = acquireQuotaSlot({ clientId: 'client-b', fingerprint: fpB2, config, estimatedCalls: 1 });
  assert.equal(reqBlocked.allowed, false);
  assert.equal(reqBlocked.code, 'DAILY_REQUEST_LIMIT');
});

// 14. 未授权访问与内测口令校验
test('14. beta auth rejects unauthenticated or tampered tokens and enforces passcode verification', () => {
  _resetBetaAuthStateForTests();
  assert.equal(verifySessionToken(null).valid, false);
  assert.equal(verifySessionToken('Bearer invalid.token').valid, false);

  // With env BETA_ACCESS_CODE
  const env = { BETA_ACCESS_CODE: 'alpha-2026' };
  const wrong = verifyBetaPasscode('wrong-code', env);
  assert.equal(wrong.ok, false);

  const ok = verifyBetaPasscode('alpha-2026', env);
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(verifySessionToken(`Bearer ${ok.token}`).valid, true);
    assert.equal(verifySessionToken(`Bearer ${ok.token}tampered`).valid, false);
  }

  // First-run claim locks itself after once
  const claimed = claimFirstRunPasscode('first-run-pass', {});
  assert.equal(claimed.ok, true);
  const secondClaim = claimFirstRunPasscode('another-pass', {});
  assert.equal(secondClaim.ok, false);
  const verifyClaimed = verifyBetaPasscode('first-run-pass', {});
  assert.equal(verifyClaimed.ok, true);
});

// 15 & 16. 本地持久化存储、版本管理与 JSON 导入格式异常处理
test('15 & 16. storage persistence, version restore, and malformed JSON import validation', async () => {
  const storage = new MemoryPromptStorage();
  const asset = createNewAsset({
    title: '科研摘要润色',
    scenario: 'academic-research',
    targetModel: 'claude',
    content: '版本一：请润色 {{topic}} 摘要。',
  });
  await storage.saveAsset(asset);

  const v2 = appendAssetVersion(asset, '版本二：请按五步法润色 {{topic}} 摘要，严禁编造数据。', '增强约束');
  await storage.saveAsset(v2);

  const restored = restoreAssetVersion(v2, asset.versions[0].id);
  await storage.saveAsset(restored);

  const listed = await storage.listAssets();
  assert.equal(listed.length, 1);
  assert.equal(listed[0].versions.length, 3);
  assert.equal(listed[0].currentContent, '版本一：请润色 {{topic}} 摘要。');

  // Round-trip valid JSON export & import
  const exported = serializeAssetsToJson(listed);
  const importedOk = parseImportedAssetsJson(exported);
  assert.equal(importedOk.ok, true);
  if (importedOk.ok) {
    assert.equal(importedOk.assets.length, 1);
  }

  // Malformed JSON syntax
  const badSyntax = parseImportedAssetsJson('{bad json');
  assert.equal(badSyntax.ok, false);

  // Schema-invalid JSON payload
  const badSchema = parseImportedAssetsJson(JSON.stringify({ assets: [{ title: '' }] }));
  assert.equal(badSchema.ok, false);
});

// 17. A/B 对照真实调用结构、盲评与辅助功能测试
test('17. A/B test schema, blind evaluation prompt, variable engine, diff, and 30+ templates', () => {
  const abSchema = createABTestSchema(6000);
  assert.equal(
    abSchema.safeParse({ promptA: 'A', promptB: 'B', testTask: 'T', temperature: 0.3 }).success,
    true
  );

  const evalMsgs = buildABEvalMessages({
    testTask: '总结文档',
    candidate1: '输出1',
    candidate2: '输出2',
  });
  // Blind prompt hides A/B provenance as Candidate 1 & Candidate 2
  assert.match(evalMsgs[1].content, /Candidate 1/);
  assert.match(evalMsgs[1].content, /Candidate 2/);

  // Variable engine pure local substitution
  const tpl = '围绕 {{topic}}，写给 {{audience}}，语气为 {{tone}}。';
  assert.deepEqual(extractVariableNames(tpl), ['topic', 'audience', 'tone']);
  const defs = syncVariableDefs(tpl, [
    { name: 'tone', label: '语气', description: '', defaultValue: '专业克制', required: false },
  ]);
  const sub = substituteVariables(tpl, defs, { topic: 'PromptLab', audience: '开发者' });
  assert.equal(sub.missingRequired.length, 0);
  assert.equal(sub.rendered, '围绕 PromptLab，写给 开发者，语气为 专业克制。');

  // Line diff utility
  const diff = computeLineDiff('行1\n行2', '行1\n行2改\n行3');
  assert.equal(diff.unchangedCount, 1);
  assert.equal(diff.removedCount, 1);
  assert.equal(diff.addedCount, 2);

  // Pricing estimation
  const cost = estimateCost('deepseek-flash', 1_000_000, 1_000_000);
  assert.equal(cost.cny, 5);
  const measured = buildUsageMetrics({
    status: 'measured',
    model: 'deepseek-flash',
    latencyMs: 500,
    promptTokens: 1000,
    completionTokens: 500,
  });
  assert.equal(measured.totalTokens, 1500);

  // Templates marketplace completeness (>= 30 templates across all 8 categories)
  assert.ok(CURATED_TEMPLATES.length >= 30);
  for (const cat of TEMPLATE_CATEGORIES) {
    assert.ok(
      CURATED_TEMPLATES.some((t) => t.category === cat),
      `Missing template category: ${cat}`
    );
  }

  // Diagnosis, Expert Critique, Reverse Engineering prompts
  assert.equal(buildDiagnosisMessages({ prompt: 'test', targetModel: 'deepseek', scenario: 'software-dev' }).length, 2);
  assert.equal(
    buildExpertCritiqueMessages({
      originalPrompt: '写代码',
      candidateOutput: '候选结果',
      targetModel: 'codex',
      scenario: 'software-dev',
      outputLanguage: 'zh-CN',
    }).length,
    2
  );
  assert.equal(
    buildReverseMessages({
      sampleContent: '这是一段用于测试反向工程分析的示例文章内容。',
      contentType: 'article',
      targetModel: 'deepseek',
      outputLanguage: 'zh-CN',
    }).length,
    2
  );
  assert.equal(createReverseSchema(6000).safeParse({ sampleContent: '太短' }).success, false);
});

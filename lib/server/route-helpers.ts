import { NextRequest, NextResponse } from 'next/server';
import { verifySessionToken } from './auth';
import { DeepSeekApiError } from './deepseek';

export function requireBetaAuth(req: NextRequest):
  | { ok: true; subject: string }
  | { ok: false; response: NextResponse } {
  const result = verifySessionToken(req.headers.get('authorization'));
  if (!result.valid) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: '未授权访问：请先通过内测访问验证后再调用 AI 服务。',
          code: 'UNAUTHORIZED',
        },
        { status: 401 }
      ),
    };
  }
  return { ok: true, subject: result.subject ?? 'beta-user' };
}

export function jsonErrorResponse(err: unknown): NextResponse {
  if (err instanceof DeepSeekApiError) {
    return NextResponse.json(
      {
        error: err.message,
        code: err.code,
      },
      { status: err.httpStatus }
    );
  }
  return NextResponse.json(
    {
      error: '服务端处理请求时发生错误，请稍后重试。',
      code: 'INTERNAL_ERROR',
    },
    { status: 500 }
  );
}

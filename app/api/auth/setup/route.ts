import { NextRequest, NextResponse } from 'next/server';
import { claimFirstRunPasscode } from '@/lib/server/auth';
import { BetaPasscodeSchema } from '@/lib/validation';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = BetaPasscodeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? '口令格式无效' },
        { status: 400 }
      );
    }

    const result = claimFirstRunPasscode(parsed.data.passcode);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({
      authenticated: true,
      token: result.token,
      message: '首次内测访问口令已设置并验证通过。正式部署前请在服务端 Secrets 中配置 BETA_ACCESS_CODE。',
    });
  } catch {
    return NextResponse.json({ error: '请求格式无效' }, { status: 400 });
  }
}

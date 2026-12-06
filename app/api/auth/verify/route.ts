import { NextRequest, NextResponse } from 'next/server';
import { verifyBetaPasscode } from '@/lib/server/auth';
import { BetaPasscodeSchema } from '@/lib/validation';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const parsed = BetaPasscodeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? '请输入有效的访问口令' },
        { status: 400 }
      );
    }

    const result = verifyBetaPasscode(parsed.data.passcode);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    return NextResponse.json({
      authenticated: true,
      token: result.token,
    });
  } catch {
    return NextResponse.json({ error: '请求格式无效' }, { status: 400 });
  }
}

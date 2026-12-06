import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, DM_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const jakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-jakarta',
  display: 'swap',
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-dm-sans',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'PromptLab — 提示词实验室',
  description:
    '专业 AI 提示词工程平台：集智能优化、多维诊断、A/B 对照实验、反向工程、变量模板与资产管理于一体，让每一次提问都接近专业水平。',
  openGraph: {
    title: 'PromptLab — 提示词实验室',
    description:
      '让每一次提问，都接近专业水平。支持提示词生成、优化、诊断、A/B 对照测试、反向工程与本地资产管理。',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'PromptLab — 提示词实验室',
    description: '让每一次提问，都接近专业水平。专业 AI 提示词工程平台。',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="zh-CN"
      suppressHydrationWarning
      className={`${jakarta.variable} ${dmSans.variable} ${jetbrainsMono.variable}`}
    >
      <body
        suppressHydrationWarning
        className="bg-zinc-50 text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100 antialiased selection:bg-violet-500/20 selection:text-violet-900 dark:selection:text-violet-200"
      >
        {children}
      </body>
    </html>
  );
}

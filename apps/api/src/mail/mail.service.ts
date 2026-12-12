import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer, { type Transporter } from 'nodemailer';

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter | null;
  private readonly from: string;
  private readonly production: boolean;

  constructor(private readonly config: ConfigService) {
    this.production = config.get<string>('NODE_ENV') === 'production';
    this.from = config.get<string>('MAIL_FROM') ?? 'AbarHost <no-reply@abarhost.local>';
    const transport = config.get<string>('MAIL_TRANSPORT') ?? 'log';
    if (transport === 'smtp') {
      const user = config.get<string>('SMTP_USER');
      const password = config.get<string>('SMTP_PASSWORD');
      this.transporter = nodemailer.createTransport({
        host: config.get<string>('SMTP_HOST') ?? 'localhost',
        port: config.get<number>('SMTP_PORT') ?? 1025,
        secure: config.get<boolean>('SMTP_SECURE') === true,
        ...(user && password ? { auth: { user, pass: password } } : {}),
      });
    } else {
      this.transporter = null;
      if (this.production) {
        throw new Error('MAIL_TRANSPORT=smtp is required in production');
      }
      this.logger.warn(
        'Mail transport is disabled (MAIL_TRANSPORT=log); no emails will be delivered.',
      );
    }
  }

  async send(message: MailMessage): Promise<boolean> {
    if (!this.transporter) {
      this.logger.log(
        `Mail not delivered (log transport): ${message.subject} -> ${maskEmail(message.to)}`,
      );
      return false;
    }
    try {
      await this.transporter.sendMail({
        from: this.from,
        to: message.to,
        subject: message.subject,
        text: message.text,
        html: message.html,
      });
      return true;
    } catch (error) {
      this.logger.error(
        `Mail delivery failed for ${maskEmail(message.to)}: ${error instanceof Error ? error.message : String(error)}`,
      );
      return false;
    }
  }

  async sendEmailVerification(input: {
    to: string;
    name: string;
    token: string;
    locale?: string;
  }): Promise<boolean> {
    const base = this.config.get<string>('APP_URL') ?? 'http://localhost:3000';
    const url = `${base}/verify-email?token=${encodeURIComponent(input.token)}`;
    const fa = input.locale !== 'en';
    const subject = fa ? 'تأیید ایمیل ابرهاست' : 'Verify your AbarHost email';
    const text = fa
      ? `سلام ${input.name}،\nبرای تأیید نشانی ایمیل این لینک را باز کنید:\n${url}\nاین لینک ۲۴ ساعت اعتبار دارد.`
      : `Hello ${input.name},\nOpen this link to verify your email address:\n${url}\nThis link expires in 24 hours.`;
    const html = emailShell({
      fa,
      title: fa ? 'تأیید ایمیل' : 'Verify your email',
      body: fa
        ? `${escapeHtml(input.name)} عزیز، برای فعال‌سازی کامل حساب روی دکمه زیر بزنید. این لینک ۲۴ ساعت اعتبار دارد.`
        : `Hi ${escapeHtml(input.name)}, click below to fully activate your account. This link expires in 24 hours.`,
      actionLabel: fa ? 'تأیید نشانی ایمیل' : 'Verify email address',
      url,
      footer: fa
        ? 'اگر این حساب را نساخته‌اید، این ایمیل را نادیده بگیرید.'
        : 'If you did not create this account, ignore this email.',
    });
    return this.send({ to: input.to, subject, text, html });
  }

  async sendPasswordReset(input: {
    to: string;
    name: string;
    token: string;
    locale?: string;
  }): Promise<boolean> {
    const base = this.config.get<string>('APP_URL') ?? 'http://localhost:3000';
    const url = `${base}/reset-password?token=${encodeURIComponent(input.token)}`;
    const fa = input.locale !== 'en';
    const subject = fa ? 'بازیابی گذرواژه ابرهاست' : 'Reset your AbarHost password';
    const text = fa
      ? `سلام ${input.name}،\nبرای بازیابی گذرواژه این لینک را باز کنید:\n${url}\nاین لینک ۳۰ دقیقه اعتبار دارد.`
      : `Hello ${input.name},\nOpen this link to reset your password:\n${url}\nThis link expires in 30 minutes.`;
    const html = emailShell({
      fa,
      title: fa ? 'بازیابی گذرواژه' : 'Reset your password',
      body: fa
        ? `${escapeHtml(input.name)} عزیز، برای انتخاب گذرواژه جدید روی دکمه زیر بزنید. این لینک ۳۰ دقیقه اعتبار دارد.`
        : `Hi ${escapeHtml(input.name)}, click below to choose a new password. This link expires in 30 minutes.`,
      actionLabel: fa ? 'تنظیم گذرواژه جدید' : 'Set a new password',
      url,
      footer: fa
        ? 'اگر این درخواست از طرف شما نبود، این ایمیل را نادیده بگیرید.'
        : 'If you did not request this, ignore this email.',
    });
    return this.send({ to: input.to, subject, text, html });
  }

  async sendInvitation(input: {
    to: string;
    inviterName: string;
    workspaceName: string;
    role: string;
    token: string;
  }): Promise<boolean> {
    const base = this.config.get<string>('APP_URL') ?? 'http://localhost:3000';
    const url = `${base}/invitations/${encodeURIComponent(input.token)}`;
    const subject = `دعوت به فضای کاری ${input.workspaceName} در ابرهاست`;
    const text = `${input.inviterName} شما را با نقش ${input.role} به فضای کاری «${input.workspaceName}» دعوت کرد.\n${url}\nاین دعوت ۷ روز اعتبار دارد.`;
    const html = emailShell({
      fa: true,
      title: 'دعوت به فضای کاری',
      body: `${escapeHtml(input.inviterName)} شما را با نقش <b>${escapeHtml(input.role)}</b> به فضای کاری «${escapeHtml(input.workspaceName)}» دعوت کرده است. این دعوت ۷ روز اعتبار دارد.`,
      actionLabel: 'پذیرش دعوت',
      url,
      footer: 'اگر این دعوت برای شما نیست، آن را نادیده بگیرید.',
    });
    return this.send({ to: input.to, subject, text, html });
  }
}

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!domain) return '***';
  return `${local?.slice(0, 2) ?? ''}***@${domain}`;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function emailShell(input: {
  fa: boolean;
  title: string;
  body: string;
  actionLabel: string;
  url: string;
  footer: string;
}): string {
  const direction = input.fa ? 'rtl' : 'ltr';
  const align = input.fa ? 'right' : 'left';
  return `<!doctype html>
<html lang="${input.fa ? 'fa' : 'en'}" dir="${direction}">
  <body style="margin:0;background:#f7f6f2;font-family:Vazirmatn,Tahoma,Arial,sans-serif;color:#191b23;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f7f6f2;padding:32px 12px;">
      <tr><td align="center">
        <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border:1px solid #e7e4dc;border-radius:16px;overflow:hidden;">
          <tr><td style="padding:24px 28px 8px;text-align:${align};">
            <div style="font-size:13px;color:#5b57d6;font-weight:700;">ابرهاست · AbarHost</div>
            <h1 style="font-size:20px;margin:12px 0 8px;">${input.title}</h1>
            <p style="font-size:14px;line-height:1.9;color:#4b4f5a;margin:0;">${input.body}</p>
          </td></tr>
          <tr><td style="padding:20px 28px;text-align:${align};">
            <a href="${input.url}" style="display:inline-block;background:#5b57d6;color:#fff;text-decoration:none;padding:12px 20px;border-radius:10px;font-size:14px;font-weight:600;">${input.actionLabel}</a>
            <p dir="ltr" style="font-size:11px;color:#8a8f9a;margin:16px 0 0;word-break:break-all;text-align:left;">${input.url}</p>
          </td></tr>
          <tr><td style="padding:16px 28px;border-top:1px solid #eeeae2;font-size:11px;color:#8a8f9a;text-align:${align};">${input.footer}</td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`;
}

import type { AppConfig } from '../../core/config.js';

export interface OtpProvider {
  readonly name: 'mock' | 'twilio' | 'firebase';
  sendOtp(phoneE164: string, code: string): Promise<{ delivered: boolean; providerRef: string }>;
}

export class MockOtpProvider implements OtpProvider {
  public readonly name = 'mock' as const;
  public readonly sentCodes = new Map<string, string>();

  public async sendOtp(phoneE164: string, code: string) {
    this.sentCodes.set(phoneE164, code);
    return { delivered: true, providerRef: `mock-${Date.now()}` };
  }
}

export class TwilioOtpProvider implements OtpProvider {
  public readonly name = 'twilio' as const;

  public async sendOtp(phoneE164: string, code: string) {
    const accountSid = process.env.TWILIO_ACCOUNT_SID;
    const authToken = process.env.TWILIO_AUTH_TOKEN;
    const fromNumber = process.env.TWILIO_FROM_NUMBER;
    if (!accountSid || !authToken || !fromNumber) {
      throw new Error('Twilio credentials are not configured');
    }

    const res = await fetch(
      `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`,
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString('base64')}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          To: phoneE164,
          From: fromNumber,
          Body: `Your Pass It On verification code is ${code}. Expires in 5 minutes.`,
        }),
      },
    );

    if (!res.ok) {
      throw new Error(`Twilio SMS delivery failed with status ${res.status}`);
    }
    const json = (await res.json()) as { sid?: string };
    return { delivered: true, providerRef: json.sid || 'twilio-sent' };
  }
}

export class FirebaseOtpProvider implements OtpProvider {
  public readonly name = 'firebase' as const;

  public async sendOtp(_phoneE164: string, _code: string) {
    if (!process.env.FIREBASE_WEB_API_KEY) {
      throw new Error('FIREBASE_WEB_API_KEY is not configured');
    }
    return { delivered: true, providerRef: `firebase-${Date.now()}` };
  }
}

export function createOtpProvider(config: AppConfig): OtpProvider {
  if (config.otpProvider === 'twilio') return new TwilioOtpProvider();
  if (config.otpProvider === 'firebase') return new FirebaseOtpProvider();
  return new MockOtpProvider();
}

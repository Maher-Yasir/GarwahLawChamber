export {};

declare global {
  interface CloudflareEnv {
    SESSION_SECRET?: string;
    INITIAL_ADMIN_SETUP_SECRET?: string;
    CRON_SECRET?: string;
    SMS_API_URL?: string;
    SMS_API_KEY?: string;
    SMS_SENDER_ID?: string;
    ADVOCATE_PHONE?: string;
    RESEND_API_KEY?: string;
    CONTACT_EMAIL_TO?: string;
    CONTACT_EMAIL_FROM?: string;
    TURNSTILE_SITE_KEY?: string;
    TURNSTILE_SECRET_KEY?: string;
  }

  interface Window {
    turnstile?: { reset: () => void };
  }
}

import openNextWorker from './.open-next/worker.js';

const CRON_PATHS = {
  '0 13 * * *': '/api/cron/send-reminders',
  '0 14 * * *': '/api/cron/backup',
};

export default {
  fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (
      url.protocol === 'http:' &&
      url.hostname !== 'localhost' &&
      url.hostname !== '127.0.0.1' &&
      !url.hostname.endsWith('.internal')
    ) {
      url.protocol = 'https:';
      return Response.redirect(url, 308);
    }
    return openNextWorker.fetch(request, env, ctx);
  },

  async scheduled(controller, env, ctx) {
    const path = CRON_PATHS[controller.cron];
    if (!path) {
      console.error(`Unknown scheduled trigger: ${controller.cron}`);
      return;
    }
    if (!env.CRON_SECRET || env.CRON_SECRET.length < 32) {
      throw new Error('A CRON_SECRET of at least 32 characters is required for scheduled tasks.');
    }

    const request = new Request(`https://garwah-law-chamber.internal${path}`, {
      headers: { Authorization: `Bearer ${env.CRON_SECRET}` },
    });
    const response = await openNextWorker.fetch(request, env, ctx);
    if (!response.ok) {
      throw new Error(`Scheduled task ${path} failed with HTTP ${response.status}: ${await response.text()}`);
    }
    if (path === CRON_PATHS['0 13 * * *']) {
      const result = await response.json();
      if (result.failed > 0) {
        throw new Error(`SMS reminder job completed with ${result.failed} failed message(s).`);
      }
    }
  },
};

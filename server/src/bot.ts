import { Bot, InlineKeyboard } from 'grammy';
import { computeDoorState, formatActivationMessage, PARTNER_DATE, type Notifier } from './app.js';
import type { Config } from './config.js';
import type { LoadedContent } from './content.js';
import type { AdventDb } from './db.js';
import { formatDateRu } from './time.js';

const EARLY_ATTEMPT_COOLDOWN_MS = 10 * 60 * 1000;

export interface AdventBotHandle {
  notifier: Notifier;
  notifyOwnerDoorUnlocked(): Promise<boolean>;
  start(): Promise<void>;
  stop(): Promise<void>;
}

export function createBot(deps: {
  config: Config;
  content: LoadedContent;
  db: AdventDb;
  now?: () => number;
}): AdventBotHandle {
  const { config, content, db } = deps;
  const getNow = deps.now ?? (() => config.fakeNowMs ?? Date.now());
  const bot = new Bot(config.botToken);
  const earlyAttemptLastSent = new Map<number, number>();

  const webAppKeyboard = () =>
    new InlineKeyboard().webApp('Открыть календарь 🎄', config.webappUrl);

  const safeSend = (chatId: number, text: string, withKeyboard = false) => {
    void bot.api
      .sendMessage(
        chatId,
        text,
        withKeyboard ? { reply_markup: webAppKeyboard() } : undefined,
      )
      .catch((err) => {
        console.error('[bot] sendMessage failed:', err instanceof Error ? err.message : err);
      });
  };

  bot.command('start', async (ctx) => {
    if (ctx.from) {
      const isNew = db.upsertSubscriber(ctx.from.id, new Date(getNow()).toISOString());
      if (ctx.from.id !== config.adminTgId) {
        const name = [ctx.from.first_name, ctx.from.last_name].filter(Boolean).join(' ') || 'Без имени';
        const handle = ctx.from.username ? `@${ctx.from.username}` : 'без username';
        const isOwner = ctx.from.id === config.ownerTgId;
        const who = isOwner ? '💖 Кошечка' : isNew ? '👀 Новый гость' : '👀 Гость';
        const suffix = isNew ? '' : ' (повторно)';
        safeSend(
          config.adminTgId,
          `${who} запустил(а) бота${suffix}:\n${name} (${handle}, id: ${ctx.from.id})`,
        );
      }
    }
    await ctx.reply('✨ Адвент-календарь ждёт тебя! Нажми кнопку ниже, чтобы открыть:', {
      reply_markup: webAppKeyboard(),
    });
  });

  bot.command('status', async (ctx) => {
    if (ctx.from?.id !== config.adminTgId) return;

    const nowMs = getNow();
    const openings = db.getOpenings();
    const activations = db.getActivations();

    const lines = ['🎄 Статус адвент-календаря:\n'];
    for (const day of content.days) {
      const state = computeDoorState(day.unlockAtMs, openings.has(day.day), nowMs);
      const dateLabel = formatDateRu(day.date);

      if (state === 'locked') {
        lines.push(`День ${day.day} (${dateLabel}): 🔒 закрыта`);
      } else if (state === 'ready') {
        lines.push(`День ${day.day} (${dateLabel}): ✨ доступна, ещё не открыта`);
      } else {
        // Content of opened days only (never closed days)
        const act = activations.get(day.day);
        let extra = '';
        if (day.type === 'certificate') {
          if (act?.used) {
            extra =
              act.scheduledFor && act.scheduledFor !== PARTNER_DATE
                ? ` · ✅ использован (дата: ${formatDateRu(act.scheduledFor)})`
                : ' · ✅ использован';
          } else if (act?.scheduledFor === PARTNER_DATE) {
            extra = ' · ✨ ждёт, пока ты назначишь дату';
          } else if (act?.scheduledFor) {
            extra = ` · 📅 ${formatDateRu(act.scheduledFor)}`;
          } else {
            extra = ' · дата не выбрана';
          }
        }
        lines.push(`День ${day.day} (${dateLabel}): 🎁 «${day.title}»${extra}`);
      }
    }

    await ctx.reply(lines.join('\n'));
  });

  bot.command('used', async (ctx) => {
    if (ctx.from?.id !== config.adminTgId) return;
    const arg = (ctx.match || '').trim();
    if (!/^[1-7]$/.test(arg)) {
      await ctx.reply('Укажи номер дня от 1 до 7, например: /used 1');
      return;
    }
    const dayNum = Number(arg);
    const day = content.byDay.get(dayNum);
    if (!day || day.type !== 'certificate') {
      await ctx.reply(`День ${dayNum} не является сертификатом.`);
      return;
    }
    if (!db.isOpened(dayNum)) {
      await ctx.reply(`День ${dayNum} ещё не открыт.`);
      return;
    }
    db.markUsed(dayNum, new Date(getNow()).toISOString());
    await ctx.reply(`✅ Сертификат дня ${dayNum} помечен как использованный.`);
  });

  bot.command('reset', async (ctx) => {
    if (ctx.from?.id !== config.adminTgId) return;
    const arg = (ctx.match || '').trim();
    if (arg !== 'confirm') {
      await ctx.reply(
        '⚠️ Это очистит все открытия, выбранные даты и отметки уведомлений.\nДля подтверждения отправь: /reset confirm',
      );
      return;
    }
    db.resetAll();
    earlyAttemptLastSent.clear();
    await ctx.reply('🗑 Готово! Таблицы openings, activations и notified очищены.');
  });

  bot.catch((err) => {
    console.error('[bot] error:', err.message);
  });

  const notifier: Notifier = {
    notifyOpened(day, title) {
      safeSend(config.adminTgId, `🎁 Она открыла день ${day}: ${title}`);
      const guestText = `🎁 Кошечка открыла подарок ${24 + day} декабря! Загляни посмотреть 👀`;
      for (const tgId of db.getSubscriberIds()) {
        if (tgId === config.ownerTgId || tgId === config.adminTgId) continue;
        safeSend(tgId, guestText, true);
      }
    },
    notifyActivation(title, date, prevDate) {
      safeSend(config.adminTgId, formatActivationMessage(title, date, prevDate));
    },
    notifyEarlyAttempt(day) {
      const nowMs = getNow();
      const last = earlyAttemptLastSent.get(day) ?? 0;
      if (nowMs - last < EARLY_ATTEMPT_COOLDOWN_MS) return;
      earlyAttemptLastSent.set(day, nowMs);
      safeSend(config.adminTgId, `😏 Она пыталась открыть день ${day} раньше времени`);
    },
  };

  let pollingStarted = false;

  return {
    notifier,
    async notifyOwnerDoorUnlocked(): Promise<boolean> {
      if (!db.isSubscriber(config.ownerTgId)) return false;
      try {
        await bot.api.sendMessage(config.ownerTgId, '🎁 Открылась новая дверца!', {
          reply_markup: webAppKeyboard(),
        });
        return true;
      } catch (err) {
        console.error(
          '[bot] failed to notify owner:',
          err instanceof Error ? err.message : err,
        );
        return false;
      }
    },
    async start() {
      try {
        await bot.api.setChatMenuButton({
          menu_button: {
            type: 'web_app',
            text: 'Адвент',
            web_app: { url: config.webappUrl },
          },
        });
      } catch (err) {
        if (!config.isProd) {
          console.warn(
            '[bot] skipped Telegram startup in dev (invalid/placeholder BOT_TOKEN):',
            err instanceof Error ? err.message : err,
          );
          return;
        }
        console.error(
          '[bot] setChatMenuButton failed:',
          err instanceof Error ? err.message : err,
        );
      }

      pollingStarted = true;
      void bot
        .start({
          onStart: () => {
            console.log('[bot] polling started');
          },
        })
        .catch((err) => {
          pollingStarted = false;
          console.error('[bot] polling stopped with error:', err instanceof Error ? err.message : err);
        });
    },
    async stop() {
      if (pollingStarted) {
        pollingStarted = false;
        await bot.stop();
      }
    },
  };
}

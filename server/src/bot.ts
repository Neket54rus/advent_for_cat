import { Bot, InlineKeyboard } from 'grammy';
import { computeDoorState, formatActivationMessage, PARTNER_DATE, type Notifier } from './app.js';
import type { Config } from './config.js';
import type { LoadedContent, LoadedDay } from './content.js';
import type { AdventDb } from './db.js';
import type { ReminderPayload } from './scheduler.js';
import { formatDateRu, isValidDateString, todayInTz } from './time.js';

const EARLY_ATTEMPT_COOLDOWN_MS = 10 * 60 * 1000

const DEFAULT_COMMANDS = [
    { command: 'start', description: 'Открыть адвент-календарь' },
]

const ADMIN_COMMANDS = [
    { command: 'status', description: 'Статус дверец и выбранных дат' },
    { command: 'date', description: 'Назначить дату: /date N YYYY-MM-DD' },
    { command: 'used', description: 'Пометить использованным: /used N' },
    { command: 'reset', description: 'Сбросить все данные (/reset confirm)' },
    { command: 'help', description: 'Шпаргалка по командам админа' },
]

export type AdminDateResult =
    | { ok: false; error: string }
    | {
          ok: true
          day: number
          title: string
          date: string
          prevDate: string | null
      }

export function applyAdminDate(params: {
    rawArgs: string
    content: LoadedContent
    db: AdventDb
    nowMs: number
    tzOffset: string
}): AdminDateResult {
    const parts = params.rawArgs.trim().split(/\s+/).filter(Boolean)
    if (
        parts.length !== 2 ||
        !/^[1-7]$/.test(parts[0]) ||
        !isValidDateString(parts[1])
    ) {
        return {
            ok: false,
            error: 'Укажи день и дату, например: /date 1 2027-01-05',
        }
    }

    const dayNum = Number(parts[0])
    const date = parts[1]
    const day = params.content.byDay.get(dayNum)
    if (!day || day.type !== 'certificate') {
        return { ok: false, error: `День ${dayNum} не является сертификатом.` }
    }
    if (!params.db.isOpened(dayNum)) {
        return { ok: false, error: `День ${dayNum} ещё не открыт.` }
    }
    if (params.db.getActivation(dayNum)?.used) {
        return { ok: false, error: `Сертификат дня ${dayNum} уже использован.` }
    }

    const today = todayInTz(params.nowMs, params.tzOffset)
    const effectiveMin =
        params.content.dateRange.min === 'today'
            ? today
            : params.content.dateRange.min > today
              ? params.content.dateRange.min
              : today

    if (date < effectiveMin || date > params.content.dateRange.max) {
        return {
            ok: false,
            error: `Дата должна быть в диапазоне ${effectiveMin} — ${params.content.dateRange.max}.`,
        }
    }

    const { prevDate } = params.db.upsertActivation(
        dayNum,
        date,
        new Date(params.nowMs).toISOString(),
    )
    return { ok: true, day: dayNum, title: day.title, date, prevDate }
}

export function formatDoorUnlockedMessage(
  dueDays: readonly Pick<LoadedDay, 'day' | 'date'>[],
  totalDays: number,
): string {
  const last = dueDays[dueDays.length - 1];
  if (!last) return '🎁 Открылась новая дверца!';

  if (dueDays.length > 1) {
    if (last.day === totalDays) {
      return `🎄✨ С наступающим! В календаре ждут новые дверцы — включая финальную (${totalDays} из ${totalDays}) 🎁`;
    }
    return `🎁 В календаре ждут новые дверцы (день ${last.day} из ${totalDays}) ✨`;
  }

  const dateLabel = formatDateRu(last.date);
  if (last.day === 1) {
    return `🎄 Адвент начинается! Открылась первая дверца — ${dateLabel} (1 из ${totalDays}) ✨`;
  }
  if (last.day === totalDays) {
    return `🎄✨ С наступающим! Открылась финальная дверца — ${dateLabel} (${totalDays} из ${totalDays}) 🎁`;
  }
  if (last.day === totalDays - 1) {
    return `✨ Открылась дверца ${dateLabel} (день ${last.day} из ${totalDays}) — до финала остался один день!`;
  }
  return `🎁 Открылась дверца ${dateLabel} (день ${last.day} из ${totalDays}) ✨`;
}

export interface AdventBotHandle {
  notifier: Notifier;
  notifyOwnerDoorUnlocked(dueDays: LoadedDay[]): Promise<boolean>;
  notifyActivationReminder(payload: ReminderPayload): Promise<boolean>;
  start(): Promise<void>;
  stop(): Promise<void>;
}

export function createBot(deps: {
    config: Config
    content: LoadedContent
    db: AdventDb
    now?: () => number
}): AdventBotHandle {
    const { config, content, db } = deps
    const getNow = deps.now ?? (() => config.fakeNowMs ?? Date.now())
    const bot = new Bot(config.botToken)
    const earlyAttemptLastSent = new Map<number, number>()

    const webAppKeyboard = () =>
        new InlineKeyboard().webApp('Открыть календарь 🎄', config.webappUrl)

    const safeSend = (chatId: number, text: string, withKeyboard = false) => {
        void bot.api
            .sendMessage(
                chatId,
                text,
                withKeyboard ? { reply_markup: webAppKeyboard() } : undefined,
            )
            .catch((err) => {
                console.error(
                    '[bot] sendMessage failed:',
                    err instanceof Error ? err.message : err,
                )
            })
    }

    const syncAdminCommands = async () => {
        try {
            await bot.api.setMyCommands(ADMIN_COMMANDS, {
                scope: { type: 'chat', chat_id: config.adminTgId },
            })
        } catch (err) {
            console.warn(
                '[bot] setMyCommands for admin failed:',
                err instanceof Error ? err.message : err,
            )
        }
    }

    bot.command('start', async (ctx) => {
        if (ctx.from) {
            const isNew = db.upsertSubscriber(
                ctx.from.id,
                new Date(getNow()).toISOString(),
            )
            if (ctx.from.id === config.adminTgId) {
                void syncAdminCommands()
            } else {
                const name =
                    [ctx.from.first_name, ctx.from.last_name]
                        .filter(Boolean)
                        .join(' ') || 'Без имени'
                const handle = ctx.from.username
                    ? `@${ctx.from.username}`
                    : 'без username'
                const isOwner = ctx.from.id === config.ownerTgId
                const who = isOwner
                    ? '💖 Кошечка'
                    : isNew
                      ? '👀 Новый гость'
                      : '👀 Гость'
                const suffix = isNew ? '' : ' (повторно)'
                safeSend(
                    config.adminTgId,
                    `${who} запустил(а) бота${suffix}:\n${name} (${handle}, id: ${ctx.from.id})`,
                )
            }
        }
        await ctx.reply(
            '✨ Адвент-календарь ждёт тебя! Нажми кнопку ниже, чтобы открыть:',
            {
                reply_markup: webAppKeyboard(),
            },
        )
    })

    bot.command('help', async (ctx) => {
        if (ctx.from?.id !== config.adminTgId) return
        await ctx.reply(
            [
                '🛠 Команды админа:',
                '/status — статус дверец и выбранных дат',
                '/date N YYYY-MM-DD — назначить дату сертификату (пример: /date 1 2027-01-05)',
                '/used N — пометить сертификат использованным (пример: /used 1)',
                '/reset confirm — очистить все открытия, даты и уведомления',
            ].join('\n'),
        )
    })

    bot.command('status', async (ctx) => {
        if (ctx.from?.id !== config.adminTgId) return

        const nowMs = getNow()
        const openings = db.getOpenings()
        const activations = db.getActivations()

        const lines = ['🎄 Статус адвент-календаря:\n']
        for (const day of content.days) {
            const state = computeDoorState(
                day.unlockAtMs,
                openings.has(day.day),
                nowMs,
            )
            const dateLabel = formatDateRu(day.date)

            if (state === 'locked') {
                lines.push(`День ${day.day} (${dateLabel}): 🔒 закрыта`)
            } else if (state === 'ready') {
                lines.push(
                    `День ${day.day} (${dateLabel}): ✨ доступна, ещё не открыта`,
                )
            } else {
                // Content of opened days only (never closed days)
                const act = activations.get(day.day)
                let extra = ''
                if (day.type === 'certificate') {
                    if (act?.used) {
                        extra =
                            act.scheduledFor &&
                            act.scheduledFor !== PARTNER_DATE
                                ? ` · ✅ использован (дата: ${formatDateRu(act.scheduledFor)})`
                                : ' · ✅ использован'
                    } else if (act?.scheduledFor === PARTNER_DATE) {
                        extra = ' · ✨ ждёт, пока ты назначишь дату'
                    } else if (act?.scheduledFor) {
                        extra = ` · 📅 ${formatDateRu(act.scheduledFor)}`
                    } else {
                        extra = ' · дата не выбрана'
                    }
                }
                lines.push(
                    `День ${day.day} (${dateLabel}): 🎁 «${day.title}»${extra}`,
                )
            }
        }

        await ctx.reply(lines.join('\n'))
    })

    bot.command('date', async (ctx) => {
        if (ctx.from?.id !== config.adminTgId) return

        const result = applyAdminDate({
            rawArgs: ctx.match || '',
            content,
            db,
            nowMs: getNow(),
            tzOffset: config.tzOffset,
        })

        if (!result.ok) {
            await ctx.reply(result.error)
            return
        }

        const formatted = formatDateRu(result.date)
        const ownerText =
            result.prevDate &&
            result.prevDate !== PARTNER_DATE &&
            result.prevDate !== result.date
                ? `✨ Дата для «${result.title}» изменена на ${formatted}!`
                : `✨ Дата для «${result.title}» назначена на ${formatted}!`

        let notifyNote = ''
        if (!db.isSubscriber(config.ownerTgId)) {
            notifyNote =
                ' (уведомление не отправлено — она ещё не запускала бота)'
        } else {
            try {
                await bot.api.sendMessage(config.ownerTgId, ownerText, {
                    reply_markup: webAppKeyboard(),
                })
                notifyNote = ' Уведомление отправлено.'
            } catch (err) {
                console.error(
                    '[bot] failed to notify owner about date:',
                    err instanceof Error ? err.message : err,
                )
                notifyNote = ' (не удалось отправить уведомление)'
            }
        }

        await ctx.reply(
            `📅 «${result.title}» — назначено на ${formatted}.${notifyNote}`,
        )
    })

    bot.command('used', async (ctx) => {
        if (ctx.from?.id !== config.adminTgId) return
        const arg = (ctx.match || '').trim()
        if (!/^[1-7]$/.test(arg)) {
            await ctx.reply('Укажи номер дня от 1 до 7, например: /used 1')
            return
        }
        const dayNum = Number(arg)
        const day = content.byDay.get(dayNum)
        if (!day || day.type !== 'certificate') {
            await ctx.reply(`День ${dayNum} не является сертификатом.`)
            return
        }
        if (!db.isOpened(dayNum)) {
            await ctx.reply(`День ${dayNum} ещё не открыт.`)
            return
        }
        db.markUsed(dayNum, new Date(getNow()).toISOString())
        await ctx.reply(
            `✅ Сертификат дня ${dayNum} помечен как использованный.`,
        )
    })

    bot.command('reset', async (ctx) => {
        if (ctx.from?.id !== config.adminTgId) return
        const arg = (ctx.match || '').trim()
        if (arg !== 'confirm') {
            await ctx.reply(
                '⚠️ Это очистит все открытия, выбранные даты и отметки уведомлений.\nДля подтверждения отправь: /reset confirm',
            )
            return
        }
        db.resetAll()
        earlyAttemptLastSent.clear()
        await ctx.reply(
            '🗑 Готово! Таблицы openings, activations и notified очищены.',
        )
    })

    bot.catch((err) => {
        console.error('[bot] error:', err.message)
    })

    const notifier: Notifier = {
        notifyOpened(day, title) {
            safeSend(config.adminTgId, `🎁 Она открыла день ${day}: ${title}`)
            const guestText = `🎁 Кошечка открыла подарок ${24 + day} декабря! Загляни посмотреть 👀`
            for (const tgId of db.getSubscriberIds()) {
                if (tgId === config.ownerTgId || tgId === config.adminTgId)
                    continue
                safeSend(tgId, guestText, true)
            }
        },
        notifyActivation(title, date, prevDate) {
            safeSend(
                config.adminTgId,
                formatActivationMessage(title, date, prevDate),
            )
        },
        notifyEarlyAttempt(day) {
            const nowMs = getNow()
            const last = earlyAttemptLastSent.get(day) ?? 0
            if (nowMs - last < EARLY_ATTEMPT_COOLDOWN_MS) return
            earlyAttemptLastSent.set(day, nowMs)
            safeSend(
                config.adminTgId,
                `😏 Она пыталась открыть день ${day} раньше времени`,
            )
        },
    }

    let pollingStarted = false

  return {
    notifier,
    async notifyOwnerDoorUnlocked(dueDays: LoadedDay[]): Promise<boolean> {
      if (!db.isSubscriber(config.ownerTgId)) return false;
      const text = formatDoorUnlockedMessage(dueDays, content.days.length);
      try {
        await bot.api.sendMessage(config.ownerTgId, text, {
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
    async notifyActivationReminder({ title, date, kind }): Promise<boolean> {
      const formatted = formatDateRu(date);
      const adminText =
        kind === 'eve'
          ? `⏰ Напоминание: завтра (${formatted}) запланирован «${title}»`
          : `⏰ Сегодня (${formatted}) запланирован «${title}»!`;
      const ownerText =
        kind === 'eve'
          ? `⏰ Напоминание: завтра (${formatted}) тебя ждёт «${title}» ✨`
          : `🎉 Сегодня (${formatted}) — «${title}»! ✨`;

      try {
        await bot.api.sendMessage(config.adminTgId, adminText);
      } catch (err) {
        console.error(
          '[bot] failed to send reminder to admin:',
          err instanceof Error ? err.message : err,
        );
        return false;
      }

      if (db.isSubscriber(config.ownerTgId)) {
        safeSend(config.ownerTgId, ownerText, true);
      }
      return true;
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

            try {
                await bot.api.setMyCommands(DEFAULT_COMMANDS)
            } catch (err) {
                console.warn(
                    '[bot] setMyCommands default failed:',
                    err instanceof Error ? err.message : err,
                )
            }
            await syncAdminCommands()

            pollingStarted = true
            void bot
                .start({
                    onStart: () => {
                        console.log('[bot] polling started')
                    },
                })
                .catch((err) => {
                    pollingStarted = false
                    console.error(
                        '[bot] polling stopped with error:',
                        err instanceof Error ? err.message : err,
                    )
                })
        },
        async stop() {
            if (pollingStarted) {
                pollingStarted = false
                await bot.stop()
            }
        },
    }
}

import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Notes, PullRequest, Ticket } from '../types'
import { NORD, THEME_DIR, parseThemeFile, resolvePalette } from './themes'
import type { Palette } from './themes'

const PANE = 'session-notes'
const PULL_REQUEST_URL = /https:\/\/[^\s/]+\/[^\s/]+\/[^\s/]+\/pull\/(\d+)/g

const isPullRequestUrl = (url: string | undefined) =>
    url !== undefined && new RegExp(PULL_REQUEST_URL.source).test(url)

const unique = <T,>(items: T[], keyOf: (item: T) => string) =>
    items.filter((item, index) => items.findIndex(one => keyOf(one) === keyOf(item)) === index)

const emptyNotes: Notes = {
    startedAs: '',
    goal: '',
    history: [],
    found: [],
    decided: [],
    done: [],
    open: [],
    next: [],
    tickets: [],
    pullRequests: [],
    updatedAt: 0,
}

const notes = atom({ plugin: 'session-notes', key: 'notes' } as const, null, {
    shape: 'notes-2',
})

const isHistoryOpen = atom({ plugin: 'session-notes', key: 'isHistoryOpen' } as const, false)

const collapsed = atom({ plugin: 'session-notes', key: 'collapsed' } as const, [])

const list = (items: unknown): string[] =>
    Array.isArray(items) ? items.map(String).filter(Boolean) : []

const tickets = (items: unknown): Ticket[] =>
    Array.isArray(items)
        ? items
              .map(item => item as Record<string, unknown>)
              .filter(item => item && item.key && !isPullRequestUrl(String(item.url ?? '')))
              .map(item => ({
                  key: String(item.key),
                  url: item.url ? String(item.url) : undefined,
              }))
        : []

const mergeTickets = (current: Ticket[], added: Ticket[]) =>
    added.reduce((all, ticket) => {
        const known = all.find(one => one.key === ticket.key)
        if (!known) return [...all, ticket]
        return all.map(one =>
            one.key === ticket.key ? { ...one, url: one.url ?? ticket.url } : one,
        )
    }, current)

const askForNotes = (current: Notes | null) =>
    [
        'You keep short notes about the conversation above, for the user, who comes back to it after hours away. Reply with JSON only, no other text, no code fence.',
        'Shape: {"goal": string, "found": string[], "decided": string[], "done": string[], "open": string[], "next": string[], "tickets": [{"key": string, "url": string}]}',
        'Use simple, common words and short lines.',
        'goal: one sentence, what is being worked on now. If the focus really changed, write the new goal; otherwise repeat the current one exactly.',
        'found, decided, open, next: at most 5 short bullets each. Remove bullets that no longer matter, add new ones.',
        'done: what has been finished so far (files changed, things built, tests passing, commits, pushes), at most 8 short bullets. Keep earlier items; merge small ones.',
        'tickets: only ticket or issue keys the conversation is about (like AIP-123), with the url if it appeared in the conversation, else an empty string. Never list pull requests here. Leave out ones already listed in the current notes.',
        current
            ? `Current notes:\n${JSON.stringify({ ...current, history: undefined, startedAs: undefined, pullRequests: undefined })}`
            : 'There are no notes yet.',
    ].join('\n')

const parseJson = (text: string): Record<string, unknown> | null => {
    const start = text.indexOf('{')
    const end = text.lastIndexOf('}')
    if (start < 0 || end < start) return null
    try {
        return JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>
    } catch {
        return null
    }
}

const applyReply = (current: Notes, reply: Record<string, unknown>, now: number): Notes => {
    const goal = String(reply.goal ?? current.goal)
    const changedGoal = current.goal !== '' && current.goal !== goal
    return {
        ...current,
        startedAs: current.startedAs || goal,
        goal,
        history: changedGoal ? [...current.history, current.goal] : current.history,
        found: list(reply.found),
        decided: list(reply.decided),
        done: list(reply.done),
        open: list(reply.open),
        next: list(reply.next),
        tickets: mergeTickets(current.tickets, tickets(reply.tickets)),
        updatedAt: now,
    }
}

const sessionKey = async ($: { session: { id: () => Promise<string> } }) =>
    `notes:${await $.session.id()}`

type Env = {
    env: { get: (name: string) => Promise<string | undefined> }
    fs: { read: (path: string) => Promise<string>; exists: (path: string) => Promise<boolean> }
}

const loadPalette = async ($: Env, name: string, mode: 'dark' | 'light'): Promise<Palette> => {
    const home = (await $.env.get('HOME')) ?? ''
    const path = `${home}/${THEME_DIR}/${name}.json`
    const file =
        name !== 'nord' && (await $.fs.exists(path)) ? parseThemeFile(await $.fs.read(path)) : null
    return resolvePalette(file, mode)
}

type Options = { theme?: string; mode?: string }

const clock = (at: number) =>
    new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

export const register: Register = (on, options) => {
    const settings = (options ?? {}) as Options
    const mode = settings.mode === 'light' ? 'light' : 'dark'
    let palette: Palette = NORD[mode] as Palette

    on('session.start', async ($, e, next) => {
        palette = await loadPalette($, settings.theme || 'nord', mode)
        const saved = (await $.store.get(await sessionKey($))) as Partial<Notes> | undefined
        await update($, notes, () => (saved ? { ...emptyNotes, ...saved } : null))
        await $.command.register({
            name: 'notes',
            description: 'Open the session notes pane',
        })
        void $.ui.open({ id: PANE, title: 'Notes', backgroundColor: 'transparent' })

        return next(e)
    })

    on('command.run', { command: 'notes' }, async $ => {
        await $.ui.open({ id: PANE, title: 'Notes', backgroundColor: 'transparent' })

        return { text: 'Notes pane opened.' }
    })

    on('turn.complete', async ($, e, next) => {
        const done = await next(e)
        if (e.isAborted || e.reason !== 'answer') return done

        const current = await read($, notes)
        $.ui.status('updating notes…')
        const reply = await $.model.fork({ prompt: askForNotes(current), effort: 'low' })
        $.ui.status(undefined)
        if (!reply.isAnswered) return done

        const parsed = parseJson(reply.text)
        if (parsed === null) return done

        const value = applyReply(current ?? emptyNotes, parsed, await $.clock.now())
        await $.store.set(await sessionKey($), value)
        await update($, notes, () => value)

        return done
    })

    on('tool.call', { tool: 'Bash' }, async ($, e, next) => {
        const ran = await next(e)
        if (!/\bgh\s+pr\s+create\b/.test(e.command) || ran.deny !== undefined || ran.isError) {
            return ran
        }
        const found: PullRequest[] = unique(
            [...(ran.text ?? '').matchAll(PULL_REQUEST_URL)].map(match => ({
                number: match[1] ?? '',
                url: match[0],
            })),
            pr => pr.url,
        )
        if (found.length === 0) return ran
        const current = (await read($, notes)) ?? emptyNotes
        const added = found.filter(pr => !current.pullRequests.some(one => one.url === pr.url))
        if (added.length === 0) return ran
        const value: Notes = {
            ...current,
            pullRequests: [...current.pullRequests, ...added],
            updatedAt: await $.clock.now(),
        }
        await $.store.set(await sessionKey($), value)
        await update($, notes, () => value)

        return ran
    }).catch(($, e, next) => next(e))

    on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
        const { Box, Text, Button, Link } = $.ui.resolve(e)
        const value = await read($, notes)
        const isOpen = await read($, isHistoryOpen)
        const hidden = await read($, collapsed)

        if (value === null) {
            return <Box padding={1}><Text color={palette.dim}>No notes yet. They fill in after Claude's first reply.</Text></Box>
        }

        const bullet = (glyph: string, color: string, item: string) => (
            <Box gap={1}>
                <Text color={color}>{glyph}</Text>
                <Box flexShrink={1}>
                    <Text color={palette.text}>{item}</Text>
                </Box>
            </Box>
        )

        const block = (id: string, title: string, glyph: string, color: string, items: string[]) =>
            items.length === 0 ? null : (
                <Box flexDirection="column">
                    <Button
                        key={`toggle-${id}`}
                        plain
                        onPress={() =>
                            update($, collapsed, list =>
                                list.includes(id) ? list.filter(one => one !== id) : [...list, id],
                            )
                        }
                    >
                        <Text color={color}>{hidden.includes(id) ? '▸' : '▾'} </Text>
                        <Text bold color={color}>
                            {title}
                        </Text>
                        <Text color={color}> {items.length}</Text>
                    </Button>
                    {!hidden.includes(id) && items.map(item => bullet(glyph, color, item))}
                </Box>
            )

        const references = [
            ...value.tickets
                .filter(ticket => !isPullRequestUrl(ticket.url))
                .map(ticket => ({ label: ticket.key, href: ticket.url })),
            ...unique(value.pullRequests, pr => pr.url).map(pr => ({
                label: `#${pr.number}`,
                href: pr.url,
            })),
        ]

        return (
            <Box flexDirection="column" gap={1} padding={1}>
                <Box
                    flexDirection="column"
                    borderStyle="round"
                    borderColor={palette.border}
                    paddingX={1}
                >
                    <Text bold color={palette.goal}>
                        {value.goal}
                    </Text>
                    {value.startedAs !== '' && value.startedAs !== value.goal && (
                        <Text italic color={palette.dim}>
                            Started as: {value.startedAs}
                        </Text>
                    )}
                </Box>
                {references.length > 0 && (
                    <Box gap={2}>
                        {references.map(ref =>
                            ref.href ? (
                                <Link href={ref.href} label={ref.label} />
                            ) : (
                                <Text color={palette.next}>{ref.label}</Text>
                            ),
                        )}
                    </Box>
                )}
                {block('next', 'Next', '→', palette.next, value.next)}
                {block('open', 'Open', '?', palette.open, value.open)}
                {block('found', 'Found', '•', palette.found, value.found)}
                {block('decided', 'Decided', '◆', palette.decided, value.decided)}
                {block('done', 'Done', '✓', palette.done, value.done)}
                {value.history.length > 0 && (
                    <Box flexDirection="column">
                        <Button
                            key="toggle-history"
                            plain
                            onPress={() => update($, isHistoryOpen, open => !open)}
                        >
                            <Text color={palette.dim}>
                                {isOpen ? '▾' : '▸'} History {value.history.length}
                            </Text>
                        </Button>
                        {isOpen &&
                            [...value.history]
                                .reverse()
                                .map(goal => bullet('·', palette.dim, goal))}
                    </Box>
                )}
                {value.updatedAt > 0 && (
                    <Text dimColor color={palette.dim}>
                        updated {clock(value.updatedAt)}
                    </Text>
                )}
            </Box>
        )
    })
}

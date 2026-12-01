export type Ticket = { key: string; url?: string }

export type PullRequest = { number: string; url: string }

export type Notes = {
    startedAs: string
    goal: string
    history: string[]
    found: string[]
    decided: string[]
    done: string[]
    open: string[]
    next: string[]
    tickets: Ticket[]
    pullRequests: PullRequest[]
    updatedAt: number
}

declare module 'claude-code' {
    interface PluginState {
        'session-notes': {
            notes: Shaped<Notes | null>
            isHistoryOpen: boolean
            collapsed: string[]
        }
    }
}

export type Palette = {
    text: string
    dim: string
    goal: string
    border: string
    found: string
    decided: string
    done: string
    open: string
    next: string
}

export type ThemeFile = {
    dark?: Partial<Palette>
    light?: Partial<Palette>
}

export const NORD: Required<ThemeFile> = {
    dark: {
        text: '#D8DEE9',
        dim: '#7B88A1',
        goal: '#ECEFF4',
        border: '#4C566A',
        found: '#81A1C1',
        decided: '#B48EAD',
        done: '#A3BE8C',
        open: '#EBCB8B',
        next: '#88C0D0',
    },
    light: {
        text: '#2E3440',
        dim: '#6B7487',
        goal: '#2E3440',
        border: '#AAB3C5',
        found: '#5E81AC',
        decided: '#8E6A98',
        done: '#5F8A45',
        open: '#A57F1F',
        next: '#2F7A8C',
    },
} as Required<ThemeFile>

export const THEME_DIR = '.config/session-notes/themes'

export const resolvePalette = (file: ThemeFile | null, mode: 'dark' | 'light'): Palette => ({
    ...(NORD[mode] as Palette),
    ...(file?.[mode] ?? {}),
})

export const parseThemeFile = (text: string): ThemeFile | null => {
    try {
        const parsed = JSON.parse(text) as ThemeFile
        return typeof parsed === 'object' && parsed !== null ? parsed : null
    } catch {
        return null
    }
}

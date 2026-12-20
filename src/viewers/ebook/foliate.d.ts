declare module 'foliate-js/view.js' {
  export interface TocItem { label: string; href: string; subitems?: TocItem[] }
  export interface Book {
    sections: { linear?: string; load(): Promise<string>; unload?(): void }[]
    metadata?: { title?: string | Record<string, string> }
    destroy?(): void
  }
  export const makeBook: (file: File) => Promise<Book>
  export interface FoliateView extends HTMLElement {
    book: { toc?: TocItem[]; metadata?: { title?: string | Record<string, string> } }
    renderer: HTMLElement & { setStyles?(css: string): void }
    open(file: File): Promise<void>
    init(o: { lastLocation?: string | null; showTextStart?: boolean }): Promise<void>
    goTo(target: string): Promise<unknown>
    goToFraction(f: number): Promise<void>
    goLeft(): Promise<void>
    goRight(): Promise<void>
    close(): void
  }
}

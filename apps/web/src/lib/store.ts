import { createStore } from 'jotai'

/**
 * Module-level Jotai store: socket handlers and async actions write to it directly
 * (store.set) outside React, so a burst of presence events never cascades through
 * React context — only components subscribed to the touched atoms re-render.
 */
export const store = createStore()

export type AppStore = typeof store

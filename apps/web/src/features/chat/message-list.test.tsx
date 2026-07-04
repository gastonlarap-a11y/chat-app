import { render, screen, waitFor, act } from '@testing-library/react'
import { Provider } from 'jotai'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { MessagesPage } from '@chat-app/shared'
import { store } from '../../lib/store'
import { MessageList } from './MessageList'

const getMessages = vi.hoisted(() => vi.fn())
vi.mock('../../lib/api', () => ({
  api: { getMessages },
  ApiError: class extends Error {},
}))

const author = { id: 'u1', username: 'alice', avatarUrl: null }

function page(
  channelId: string,
  ids: number[],
  nextCursor: string | null,
): MessagesPage {
  return {
    // API convention: newest first.
    items: ids.map((id) => ({
      id: String(id),
      channelId,
      author,
      content: `message ${id}`,
      createdAt: '2026-07-04T10:00:00.000Z',
    })),
    nextCursor,
  }
}

/** Capturing IntersectionObserver stub: tests trigger the callback manually. */
class ObserverStub {
  static instances: ObserverStub[] = []
  callback: IntersectionObserverCallback
  constructor(callback: IntersectionObserverCallback) {
    this.callback = callback
    ObserverStub.instances.push(this)
  }
  observe() {}
  disconnect() {}
  unobserve() {}
}

describe('MessageList infinite scroll', () => {
  beforeEach(() => {
    getMessages.mockReset()
    ObserverStub.instances = []
    vi.stubGlobal('IntersectionObserver', ObserverStub)
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      cb(0)
      return 0
    })
  })

  it('loads the first page and renders it oldest→newest', async () => {
    getMessages.mockResolvedValueOnce(page('chan-first', [52, 51], '51'))
    render(
      <Provider store={store}>
        <MessageList channelId="chan-first" />
      </Provider>,
    )

    await waitFor(() =>
      expect(screen.getByText('message 51')).toBeInTheDocument(),
    )
    const rendered = screen
      .getAllByText(/^message /)
      .map((node) => node.textContent)
    expect(rendered).toEqual(['message 51', 'message 52'])
    expect(getMessages).toHaveBeenCalledWith('chan-first')
  })

  it('fetches the older page with the cursor when the top sentinel intersects', async () => {
    getMessages
      .mockResolvedValueOnce(page('chan-cursor', [52, 51], '51'))
      .mockResolvedValueOnce(page('chan-cursor', [50, 49], null))
    render(
      <Provider store={store}>
        <MessageList channelId="chan-cursor" />
      </Provider>,
    )
    await waitFor(() =>
      expect(screen.getByText('message 51')).toBeInTheDocument(),
    )

    const observer = ObserverStub.instances.at(-1)
    expect(observer).toBeDefined()
    await act(async () => {
      observer!.callback(
        [{ isIntersecting: true } as IntersectionObserverEntry],
        observer as unknown as IntersectionObserver,
      )
      await Promise.resolve()
    })

    await waitFor(() =>
      expect(screen.getByText('message 49')).toBeInTheDocument(),
    )
    expect(getMessages).toHaveBeenLastCalledWith('chan-cursor', '51')
    const rendered = screen
      .getAllByText(/^message /)
      .map((node) => node.textContent)
    expect(rendered).toEqual([
      'message 49',
      'message 50',
      'message 51',
      'message 52',
    ])
  })

  it('shows the empty state for a channel with no history', async () => {
    getMessages.mockResolvedValueOnce(page('chan-empty', [], null))
    render(
      <Provider store={store}>
        <MessageList channelId="chan-empty" />
      </Provider>,
    )
    await waitFor(() =>
      expect(screen.getByText(/No messages yet/)).toBeInTheDocument(),
    )
  })

  it('shows a retryable error state when the first load fails', async () => {
    getMessages
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce(page('chan-error', [1], null))
    render(
      <Provider store={store}>
        <MessageList channelId="chan-error" />
      </Provider>,
    )
    const retry = await screen.findByRole('button', { name: 'Retry' })
    await act(async () => {
      retry.click()
      await Promise.resolve()
    })
    await waitFor(() =>
      expect(screen.getByText('message 1')).toBeInTheDocument(),
    )
  })
})

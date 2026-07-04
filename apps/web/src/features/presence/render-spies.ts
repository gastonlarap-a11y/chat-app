/**
 * Test seams for the render-isolation tests (no-ops in production): the member
 * list/rows report each render so tests can prove presence updates stay isolated.
 */
export const __memberRowRenderSpy: { current?: (userId: string) => void } = {}
export const __memberListRenderSpy: { current?: () => void } = {}

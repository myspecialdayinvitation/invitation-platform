import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAutosave } from './useAutosave';

describe('useAutosave', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('debounces edits and saves the latest snapshot once', async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    const { result, rerender } = renderHook(({ value }) => useAutosave({ value, save, delay: 1500 }), {
      initialProps: { value: { title: 'a' } },
    });
    expect(result.current.status).toBe('saved');
    rerender({ value: { title: 'ab' } });
    expect(result.current.status).toBe('dirty');
    await act(() => vi.advanceTimersByTimeAsync(1000));
    rerender({ value: { title: 'abc' } });
    await act(() => vi.advanceTimersByTimeAsync(1000));
    expect(save).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(600));
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith({ title: 'abc' });
    expect(result.current.status).toBe('saved');
    expect(result.current.dirty).toBe(false);
  });

  it('never saves invalid snapshots', async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    const { result, rerender } = renderHook(
      ({ value }) => useAutosave({ value, save, canSave: (v) => v.title.length > 0 }),
      { initialProps: { value: { title: 'a' } } },
    );
    rerender({ value: { title: '' } });
    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(save).not.toHaveBeenCalled();
    expect(result.current.status).toBe('invalid');
  });

  it('reports errors and retries on flush', async () => {
    const save = vi.fn().mockRejectedValueOnce(new Error('Failed to fetch')).mockResolvedValue(undefined);
    const { result, rerender } = renderHook(({ value }) => useAutosave({ value, save }), {
      initialProps: { value: { n: 1 } },
    });
    rerender({ value: { n: 2 } });
    await act(() => vi.advanceTimersByTimeAsync(1600));
    expect(result.current.status).toBe('error');
    expect(result.current.error).toMatch(/connection/i);
    let ok = false;
    await act(async () => {
      ok = await result.current.flush();
    });
    expect(ok).toBe(true);
    expect(result.current.status).toBe('saved');
    expect(save).toHaveBeenCalledTimes(2);
  });
});

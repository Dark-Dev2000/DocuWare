// Test du hook useDebounce (recherche 300 ms — exigence front §1.1).
import { describe, it, expect, vi } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useDebounce } from '../hooks/useDebounce';

describe('useDebounce', () => {
  it('retarde la mise à jour de la valeur', async () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook(({ valeur }) => useDebounce(valeur, 300), {
      initialProps: { valeur: 'a' },
    });
    rerender({ valeur: 'ab' });
    expect(result.current).toBe('a'); // pas encore propagée
    act(() => { vi.advanceTimersByTime(350); });
    expect(result.current).toBe('ab');
    vi.useRealTimers();
  });
});

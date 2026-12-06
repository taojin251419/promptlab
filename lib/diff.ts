export interface DiffLine {
  type: 'unchanged' | 'added' | 'removed';
  text: string;
  oldLineNumber?: number;
  newLineNumber?: number;
}

export interface DiffSummary {
  lines: DiffLine[];
  addedCount: number;
  removedCount: number;
  unchangedCount: number;
}

/**
 * Pure line-level LCS diff algorithm for version comparison and A/B output comparison.
 */
export function computeLineDiff(beforeText: string, afterText: string): DiffSummary {
  const a = beforeText.replace(/\r\n/g, '\n').split('\n');
  const b = afterText.replace(/\r\n/g, '\n').split('\n');

  const m = a.length;
  const n = b.length;

  // Guard against huge inputs causing O(m*n) memory blowup
  if (m * n > 400_000) {
    const fallbackLines: DiffLine[] = [
      ...a.map((text, idx) => ({ type: 'removed' as const, text, oldLineNumber: idx + 1 })),
      ...b.map((text, idx) => ({ type: 'added' as const, text, newLineNumber: idx + 1 })),
    ];
    return {
      lines: fallbackLines,
      addedCount: n,
      removedCount: m,
      unchangedCount: 0,
    };
  }

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));

  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = dp[i + 1][j + 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
  }

  const lines: DiffLine[] = [];
  let i = 0;
  let j = 0;
  let addedCount = 0;
  let removedCount = 0;
  let unchangedCount = 0;

  while (i < m && j < n) {
    if (a[i] === b[j]) {
      lines.push({
        type: 'unchanged',
        text: a[i],
        oldLineNumber: i + 1,
        newLineNumber: j + 1,
      });
      unchangedCount++;
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      lines.push({
        type: 'removed',
        text: a[i],
        oldLineNumber: i + 1,
      });
      removedCount++;
      i++;
    } else {
      lines.push({
        type: 'added',
        text: b[j],
        newLineNumber: j + 1,
      });
      addedCount++;
      j++;
    }
  }

  while (i < m) {
    lines.push({ type: 'removed', text: a[i], oldLineNumber: i + 1 });
    removedCount++;
    i++;
  }

  while (j < n) {
    lines.push({ type: 'added', text: b[j], newLineNumber: j + 1 });
    addedCount++;
    j++;
  }

  return { lines, addedCount, removedCount, unchangedCount };
}

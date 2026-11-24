/** Unified diff between two texts (line-based LCS; fine for source files of normal size). */
export function unifiedDiff(a: string, b: string, fileA: string, fileB = fileA, context = 3): string {
  if (a === b) return '';
  const A = a.split('\n');
  const B = b.split('\n');
  // trim common prefix/suffix to keep the DP small
  let pre = 0;
  while (pre < A.length && pre < B.length && A[pre] === B[pre]) pre++;
  let suf = 0;
  while (suf < A.length - pre && suf < B.length - pre && A[A.length - 1 - suf] === B[B.length - 1 - suf]) suf++;
  const a2 = A.slice(pre, A.length - suf);
  const b2 = B.slice(pre, B.length - suf);
  const n = a2.length;
  const m = b2.length;
  const dp: Uint32Array[] = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i]![j] = a2[i] === b2[j] ? dp[i + 1]![j + 1]! + 1 : Math.max(dp[i + 1]![j]!, dp[i]![j + 1]!);
  type Op = { t: ' ' | '-' | '+'; line: string; ai: number; bi: number };
  const ops: Op[] = [];
  for (let k = 0; k < pre; k++) ops.push({ t: ' ', line: A[k]!, ai: k, bi: k });
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && a2[i] === b2[j]) { ops.push({ t: ' ', line: a2[i]!, ai: pre + i, bi: pre + j }); i++; j++; }
    // prefer deletions before insertions, like `diff -u`
    else if (i < n && (j === m || dp[i + 1]![j]! >= dp[i]![j + 1]!)) { ops.push({ t: '-', line: a2[i]!, ai: pre + i, bi: pre + j }); i++; }
    else { ops.push({ t: '+', line: b2[j]!, ai: pre + i, bi: pre + j }); j++; }
  }
  for (let k = 0; k < suf; k++) ops.push({ t: ' ', line: A[A.length - suf + k]!, ai: A.length - suf + k, bi: B.length - suf + k });

  const out = [`--- ${fileA}`, `+++ ${fileB}`];
  let k = 0;
  while (k < ops.length) {
    while (k < ops.length && ops[k]!.t === ' ') k++;
    if (k >= ops.length) break;
    let start = Math.max(0, k - context);
    let end = k;
    // extend hunk while changes are within 2*context lines
    while (end < ops.length) {
      if (ops[end]!.t !== ' ') { end++; continue; }
      let run = 0;
      while (end + run < ops.length && ops[end + run]!.t === ' ') run++;
      if (end + run >= ops.length || run > context * 2) { end = Math.min(ops.length, end + context); break; }
      end += run;
    }
    const hunk = ops.slice(start, end);
    const aStart = hunk.find((o) => o.t !== '+')?.ai ?? hunk[0]!.ai;
    const bStart = hunk.find((o) => o.t !== '-')?.bi ?? hunk[0]!.bi;
    const aLen = hunk.filter((o) => o.t !== '+').length;
    const bLen = hunk.filter((o) => o.t !== '-').length;
    out.push(`@@ -${aLen ? aStart + 1 : aStart},${aLen} +${bLen ? bStart + 1 : bStart},${bLen} @@`);
    for (const o of hunk) out.push(o.t + o.line);
    k = end;
    start = end;
  }
  return out.join('\n') + '\n';
}
